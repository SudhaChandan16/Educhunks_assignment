package com.logistics.tracking.repository;

import com.logistics.tracking.model.TrackingShipment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TrackingShipmentRepository extends JpaRepository<TrackingShipment, String> {
}
