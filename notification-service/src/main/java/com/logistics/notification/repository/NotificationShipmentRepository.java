package com.logistics.notification.repository;

import com.logistics.notification.model.NotificationShipment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface NotificationShipmentRepository extends JpaRepository<NotificationShipment, String> {
}
