package com.logistics.order.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "shipments")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Shipment {

    @Id
    @Column(length = 50)
    private String id; // Tracking number (e.g. TRK983274293)

    @Column(name = "seller_id", nullable = false)
    private String sellerId; // The email of the seller extracted from JWT

    @Column(name = "buyer_email", nullable = false)
    private String buyerEmail;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal weight;

    @Column(name = "destination_address", nullable = false, columnDefinition = "TEXT")
    private String destinationAddress;

    @Column(name = "delivery_partner_id")
    private Long deliveryPartnerId;

    @Column(name = "current_status", nullable = false, length = 50)
    private String currentStatus;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        if (currentStatus == null) {
            currentStatus = "CREATED";
        }
    }
}
