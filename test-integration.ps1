# =====================================================================
# LOGISTICS & SHIPMENT TRACKING API - INTEGRATION TEST SCRIPT
# =====================================================================

# Helper function to get auth token (Login if exists, Register if new)
function Get-AuthToken($email, $password, $role) {
    try {
        # Try Login
        $loginBody = @{ email = $email; password = $password } | ConvertTo-Json
        $res = Invoke-RestMethod -Uri "http://localhost:8081/api/auth/login" -Method Post -ContentType "application/json" -Body $loginBody
        return $res.token
    } catch {
        # Register if Login fails
        $registerBody = @{ email = $email; password = $password; role = $role } | ConvertTo-Json
        $res = Invoke-RestMethod -Uri "http://localhost:8081/api/auth/register" -Method Post -ContentType "application/json" -Body $registerBody
        return $res.token
    }
}

Write-Host "--- 1. Authenticating / Registering Users ---" -ForegroundColor Cyan

# Authenticate Seller
$sellerToken = Get-AuthToken -email "seller@my-ecommerce.com" -password "securepassword" -role "SELLER"
Write-Host "Seller Authenticated. Token: $($sellerToken.Substring(0,15))..." -ForegroundColor Green

# Authenticate Delivery Partner
$partnerToken = Get-AuthToken -email "ramesh.delivery@courier.com" -password "driverpassword" -role "DELIVERY_PARTNER"
Write-Host "Delivery Partner Authenticated. Token: $($partnerToken.Substring(0,15))..." -ForegroundColor Green

# Headers
$sellerHeaders = @{ "Authorization" = "Bearer $sellerToken" }
$partnerHeaders = @{ "Authorization" = "Bearer $partnerToken" }

Write-Host "`n--- 2. Registering Webhook URL for Seller ---" -ForegroundColor Cyan
# Register notification receiver (Built-in offline test receiver in notification-service)
$webhookUrl = "http://notification-service:8084/api/notifications/webhooks/test-receiver"
try {
    $webhookReg = Invoke-RestMethod -Uri "http://localhost:8084/api/notifications/webhooks" -Method Post -Headers $sellerHeaders -ContentType "application/json" -Body "{`"webhookUrl`":`"$webhookUrl`"}"
    Write-Host "Webhook Registered: $($webhookReg.webhookUrl)" -ForegroundColor Green
} catch {
    # If already registered, it might throw a duplicate error or work silently
    Write-Host "Webhook registration processed." -ForegroundColor Yellow
}

Write-Host "`n--- 3. Creating Shipment (Seller) ---" -ForegroundColor Cyan
$shipmentBody = '{"buyerEmail":"buyer@gmail.com","weight":2.5,"destinationAddress":"Flat 402, Sea Breeze, Bandra, Mumbai"}'
$shipment = Invoke-RestMethod -Uri "http://localhost:8082/api/orders/shipments" -Method Post -Headers $sellerHeaders -ContentType "application/json" -Body $shipmentBody
$trk = $shipment.id
Write-Host "Shipment Created! Tracking ID: $trk" -ForegroundColor Green

# Give Kafka 2 seconds to synchronize tracking_db and notification_db
Start-Sleep -Seconds 2

Write-Host "`n--- 4. Assigning Delivery Partner Ramesh (ID: 1) ---" -ForegroundColor Cyan
$assignedShipment = Invoke-RestMethod -Uri "http://localhost:8082/api/orders/shipments/$trk/assign?partnerId=1" -Method Post -Headers $sellerHeaders
Write-Host "Delivery Partner Assigned. Partner ID in DB: $($assignedShipment.deliveryPartnerId)" -ForegroundColor Green

Write-Host "`n--- 5. Testing Finite State Machine (FSM) Security ---" -ForegroundColor Cyan
Write-Host "Attempting invalid transition: CREATED -> DELIVERED (Skipping PICKED_UP, IN_TRANSIT, etc.)" -ForegroundColor Yellow
try {
    $res = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/status" -Method Put -Headers $partnerHeaders -ContentType "application/json" -Body '{"status":"DELIVERED"}'
    Write-Host "WARNING: State machine bypassed! Status updated: $($res.currentStatus)" -ForegroundColor Red
} catch {
    $errRes = $_.Exception.Response
    $statusCode = $errRes.StatusCode
    Write-Host "FSM Blocked invalid transition successfully! Response Code: $statusCode (Bad Request/Forbidden)" -ForegroundColor Green
}

Write-Host "`n--- 6. Moving shipment through valid lifecycle states ---" -ForegroundColor Cyan

# CREATED -> PICKED_UP
$picked = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/status" -Method Put -Headers $partnerHeaders -ContentType "application/json" -Body '{"status":"PICKED_UP"}'
Write-Host "Status updated to: $($picked.currentStatus)" -ForegroundColor Green
Start-Sleep -Seconds 1

# PICKED_UP -> IN_TRANSIT
$transit = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/status" -Method Put -Headers $partnerHeaders -ContentType "application/json" -Body '{"status":"IN_TRANSIT"}'
Write-Host "Status updated to: $($transit.currentStatus)" -ForegroundColor Green
Start-Sleep -Seconds 1

# IN_TRANSIT -> OUT_FOR_DELIVERY
$outForDelivery = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/status" -Method Put -Headers $partnerHeaders -ContentType "application/json" -Body '{"status":"OUT_FOR_DELIVERY"}'
Write-Host "Status updated to: $($outForDelivery.currentStatus)" -ForegroundColor Green
Start-Sleep -Seconds 1

# OUT_FOR_DELIVERY -> DELIVERED
$delivered = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/status" -Method Put -Headers $partnerHeaders -ContentType "application/json" -Body '{"status":"DELIVERED"}'
Write-Host "Status updated to: $($delivered.currentStatus)" -ForegroundColor Green
Start-Sleep -Seconds 2 # Wait for event synchronization

Write-Host "`n--- 7. Fetching Tracking Transition Logs (Chronological History) ---" -ForegroundColor Cyan
$history = Invoke-RestMethod -Uri "http://localhost:8083/api/tracking/$trk/history" -Method Get -Headers $sellerHeaders
foreach ($log in $history) {
    Write-Host "- [$($log.changedAt)] Status: $($log.oldStatus) -> $($log.newStatus) (Changed by: $($log.changedBy))" -ForegroundColor Gray
}

Write-Host "`n--- 8. Checking Webhook Logs ---" -ForegroundColor Cyan
$webhookLogs = Invoke-RestMethod -Uri "http://localhost:8084/api/notifications/webhooks/logs/$trk" -Method Get -Headers $sellerHeaders
foreach ($wlog in $webhookLogs) {
    Write-Host "- URL: $($wlog.webhookUrl) | Status Code: $($wlog.responseStatus) | Delivered: $($wlog.delivered)" -ForegroundColor Gray
}

Write-Host "`n--- 9. Fetching Final Order Details from Order Service ---" -ForegroundColor Cyan
$finalOrder = Invoke-RestMethod -Uri "http://localhost:8082/api/orders/shipments/$trk" -Method Get -Headers $sellerHeaders
Write-Host "Order current status in main database: $($finalOrder.currentStatus)" -ForegroundColor Green
