package com.spiceroute.management;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DiningTableRepository extends JpaRepository<DiningTable, UUID> {
  @Query(
      value =
          "SELECT t.* FROM restaurant_tables t JOIN usable_tables q ON q.id=t.id WHERE t.branch_id=:id ORDER BY t.label",
      nativeQuery = true)
  List<DiningTable> findByBranch_IdOrderByLabelAsc(@Param("id") UUID branchId);

  @Query(
      value =
          "SELECT t.* FROM restaurant_tables t JOIN usable_tables q ON q.id=t.id WHERE t.branch_id=:id AND t.active ORDER BY t.label",
      nativeQuery = true)
  List<DiningTable> findByBranch_IdAndActiveTrueOrderByLabelAsc(@Param("id") UUID branchId);

  @Query(
      value =
          "SELECT t.branch_id FROM restaurant_tables t JOIN usable_tables q ON q.id=t.id WHERE t.id=:id",
      nativeQuery = true)
  Optional<UUID> findBranchId(@Param("id") UUID id);

  @Query(
      value =
          "SELECT t.* FROM restaurant_tables t JOIN usable_tables q ON q.id=t.id WHERE t.token=:token AND t.active",
      nativeQuery = true)
  Optional<DiningTable> findAvailableByToken(@Param("token") UUID token);
}
