package com.logistics.tracking.service;

import com.logistics.common.exception.InvalidStatusTransitionException;
import org.springframework.stereotype.Service;

import java.util.Set;

@Service
public class FsmService {

    private static final Set<String> VALID_STATES = Set.of(
            "CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"
    );

    public void validateTransition(String currentStatus, String targetStatus) {
        if (!VALID_STATES.contains(targetStatus)) {
            throw new InvalidStatusTransitionException("Error: Target status '" + targetStatus + "' is invalid.");
        }

        if (currentStatus == null) {
            if (!"CREATED".equals(targetStatus)) {
                throw new InvalidStatusTransitionException("Error: Initial status must be 'CREATED'.");
            }
            return;
        }

        if (currentStatus.equals(targetStatus)) {
            // Already in this state, redundant transition but not strictly forbidden (or can just allow it silently)
            return;
        }

        boolean allowed = false;

        switch (currentStatus) {
            case "CREATED":
                allowed = "PICKED_UP".equals(targetStatus);
                break;
            case "PICKED_UP":
                allowed = "IN_TRANSIT".equals(targetStatus);
                break;
            case "IN_TRANSIT":
                allowed = "OUT_FOR_DELIVERY".equals(targetStatus);
                break;
            case "OUT_FOR_DELIVERY":
                allowed = "DELIVERED".equals(targetStatus) || "FAILED".equals(targetStatus);
                break;
            case "FAILED":
                // Drivers can pick up/re-attempt failed shipments
                allowed = "PICKED_UP".equals(targetStatus) || "OUT_FOR_DELIVERY".equals(targetStatus);
                break;
            case "DELIVERED":
                // Delivered is a final state!
                allowed = false;
                break;
        }

        if (!allowed) {
            throw new InvalidStatusTransitionException(currentStatus, targetStatus);
        }
    }
}
