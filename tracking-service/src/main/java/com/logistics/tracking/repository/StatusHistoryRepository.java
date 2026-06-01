package com.logistics.tracking.repository;

import com.logistics.tracking.model.StatusHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface StatusHistoryRepository extends JpaRepository<StatusHistory, Long> {
    List<StatusHistory> findByShipmentIdOrderByChangedAtAsc(String shipmentId);
}
