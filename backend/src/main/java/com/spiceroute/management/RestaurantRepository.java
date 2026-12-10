package com.spiceroute.management;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RestaurantRepository extends JpaRepository<Restaurant, UUID> {
  boolean existsByIdAndOwnerIdAndActiveTrueAndArchivedFalse(UUID id, UUID ownerId);

  List<Restaurant> findAllByOrderByNameAsc();

  List<Restaurant> findByOwnerIdOrderByNameAsc(UUID ownerId);

  @Query(
      value =
          """
          SELECT r.* FROM restaurants r JOIN usable_restaurants q ON q.id=r.id
          WHERE r.owner_id=:userId OR EXISTS (
              SELECT 1 FROM branch_assignments a JOIN branches b ON b.id=a.branch_id
              JOIN usable_branches x ON x.id=b.id
              WHERE b.restaurant_id=r.id AND a.user_id=:userId
          ) ORDER BY r.name
          """,
      nativeQuery = true)
  List<Restaurant> findAccessible(@Param("userId") UUID userId);

  @Query(
      value = "SELECT EXISTS (SELECT 1 FROM usable_restaurants WHERE id=:id AND owner_id=:owner)",
      nativeQuery = true)
  boolean isUsable(@Param("id") UUID id, @Param("owner") UUID owner);
}
