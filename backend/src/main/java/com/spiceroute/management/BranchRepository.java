package com.spiceroute.management;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BranchRepository extends JpaRepository<Branch, UUID> {
  @Query(
      value =
          """
          SELECT b.* FROM branches b JOIN usable_branches q ON q.id=b.id
          JOIN restaurants r ON r.id=b.restaurant_id
          WHERE r.owner_id=:userId OR EXISTS (
              SELECT 1 FROM branch_assignments a WHERE a.branch_id=b.id AND a.user_id=:userId
          ) ORDER BY b.name
          """,
      nativeQuery = true)
  List<Branch> findAccessible(@Param("userId") UUID userId);

  @Query(
      value =
          """
          SELECT count(*) FROM branches b JOIN usable_branches q ON q.id=b.id
          JOIN restaurants r ON r.id=b.restaurant_id WHERE b.id=:branchId AND (
              r.owner_id=:userId OR EXISTS (SELECT 1 FROM branch_assignments a
                  WHERE a.branch_id=b.id AND a.user_id=:userId))
          """,
      nativeQuery = true)
  long countAccessible(@Param("branchId") UUID branchId, @Param("userId") UUID userId);

  List<Branch> findByRestaurant_OwnerIdOrderByNameAsc(UUID ownerId);

  @Query("SELECT b.id FROM Branch b WHERE b.restaurant.ownerId = :ownerId")
  List<UUID> findOwnedBranchIds(@Param("ownerId") UUID ownerId);
}
