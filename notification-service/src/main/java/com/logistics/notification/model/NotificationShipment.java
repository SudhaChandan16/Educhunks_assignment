package com.logistics.notification.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "notification_shipments")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationShipment {

    @Id
    @Column(name = "shipment_id", length = 50)
    private String shipmentId;

    @Column(name = "seller_id", nullable = false)
    private String sellerId;

    @Column(name = "buyer_email", nullable = false)
    private String buyerEmail;
}
