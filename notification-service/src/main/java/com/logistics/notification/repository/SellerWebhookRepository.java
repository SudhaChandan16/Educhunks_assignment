package com.logistics.notification.repository;

import com.logistics.notification.model.SellerWebhook;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface SellerWebhookRepository extends JpaRepository<SellerWebhook, Long> {
    List<SellerWebhook> findBySellerIdAndActiveTrue(String sellerId);
}
