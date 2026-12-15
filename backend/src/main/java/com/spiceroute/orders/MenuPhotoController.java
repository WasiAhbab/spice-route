package com.spiceroute.orders;

import com.spiceroute.common.RateLimiter;
import com.spiceroute.security.AccessService;
import com.spiceroute.security.AuthService;
import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
class MenuPhotoController {
  private static final CacheControl PHOTO_CACHE =
      CacheControl.maxAge(5, TimeUnit.MINUTES).cachePublic();

  private final JdbcTemplate db;
  private final AccessService access;
  private final RateLimiter limiter;
  private final MenuService menus;

  MenuPhotoController(
      JdbcTemplate db, AccessService access, RateLimiter limiter, MenuService menus) {
    this.db = db;
    this.access = access;
    this.limiter = limiter;
    this.menus = menus;
  }

  @Transactional
  @PostMapping(
      path = "/api/menu/restaurants/{restaurantId}",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Map<String, UUID> addWithPhoto(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable UUID restaurantId,
      @RequestPart("item") MenuService.ItemInput input,
      @RequestPart("photo") MultipartFile photo) {
    UUID item = menus.addItem(actor, restaurantId, input);
    UUID version = savePhoto(actor, restaurantId, item, photo);
    return Map.of("id", item, "photo_version", version);
  }

  @PostMapping(
      path = "/api/menu/items/{item}/photo",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  Map<String, UUID> upload(
      @AuthenticationPrincipal AuthService.Actor actor,
      @PathVariable UUID item,
      @RequestParam("photo") MultipartFile upload) {
    return Map.of("photo_version", savePhoto(actor, requireCatalogItem(actor, item), item, upload));
  }

  private UUID savePhoto(
      AuthService.Actor actor, UUID restaurant, UUID item, MultipartFile upload) {
    limiter.enforce("menu-photo", actor.id().toString(), 120, Duration.ofHours(1));
    if (upload.isEmpty()) throw new IllegalArgumentException("Choose a photo to upload.");
    if (upload.getSize() > 2 * 1024 * 1024) {
      throw new ResponseStatusException(
          HttpStatus.PAYLOAD_TOO_LARGE, "Upload an image under 2 MB.");
    }
    byte[] jpeg;
    try (var input = upload.getInputStream()) {
      jpeg = MenuPhotoImage.normalize(input);
    } catch (IOException exception) {
      throw MenuPhotoImage.invalidPhoto();
    }
    UUID version = UUID.randomUUID();
    int changed =
        db.update(
            """
            INSERT INTO menu_item_photos (item_id, version, jpeg)
            SELECT id, ?, ? FROM menu_items WHERE id=? AND restaurant_id=? AND active FOR SHARE
            ON CONFLICT (item_id) DO UPDATE SET version=excluded.version, jpeg=excluded.jpeg
            """,
            version,
            jpeg,
            item,
            restaurant);
    if (changed == 0)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found");
    return version;
  }

  @DeleteMapping("/api/menu/items/{item}/photo")
  Map<String, Boolean> remove(
      @AuthenticationPrincipal AuthService.Actor actor, @PathVariable UUID item) {
    requireCatalogItem(actor, item);
    db.update("DELETE FROM menu_item_photos WHERE item_id=?", item);
    return Map.of("ok", true);
  }

  @GetMapping("/api/public/menu/photos/{version}")
  ResponseEntity<byte[]> photo(@PathVariable UUID version, WebRequest request) {
    byte[] jpeg =
        db
            .query(
                """
                SELECT p.jpeg FROM menu_item_photos p
                JOIN menu_items m ON m.id=p.item_id AND m.active
                JOIN usable_restaurants r ON r.id=m.restaurant_id
                WHERE p.version=?
                """,
                (rs, row) -> rs.getBytes(1),
                version)
            .stream()
            .findFirst()
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Photo not found"));
    String tag = "\"" + version + "\"";
    if (request.checkNotModified(tag)) {
      return ResponseEntity.status(HttpStatus.NOT_MODIFIED)
          .cacheControl(PHOTO_CACHE)
          .eTag(tag)
          .build();
    }
    return ResponseEntity.ok()
        .contentType(MediaType.IMAGE_JPEG)
        .cacheControl(PHOTO_CACHE)
        .eTag(tag)
        .body(jpeg);
  }

  private UUID requireCatalogItem(AuthService.Actor actor, UUID item) {
    access.owner(actor);
    UUID restaurant =
        db
            .query(
                """
                SELECT restaurant_id FROM menu_items WHERE id=? AND active
                """,
                (rs, row) -> rs.getObject(1, UUID.class),
                item)
            .stream()
            .findFirst()
            .orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Menu item not found"));
    access.restaurant(actor, restaurant);
    return restaurant;
  }
}
