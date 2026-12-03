# Backend Extension Proposals (Optional Future Enhancements)

No files or schemas in `C:\Users\Virat\Downloads\CHESS KNIGHT CLUB` or production Cloudflare/Supabase deployments were modified during mobile app construction. The mobile app operates completely on the live documented Worker `/api/*` surface.

Should Chess Knight Club wish to enable deeper native features later, the following additive, backward-compatible Worker endpoints are recommended for founder approval:

1. **`POST /api/notifications/device-token` & `DELETE /api/notifications/device-token`**
   - Purpose: Register/unregister Expo Push Notification tokens per authenticated user ID for server-triggered alerts when rounds publish, registration receipts clear, or club announcements broadcast.
   - Mobile integration point: `src/services/notifications.ts`.

2. **`GET /api/payments/native-config` (Public/Authenticated Gateway Checkout Metadata)**
   - Purpose: Provide mobile checkout key IDs / deep-link parameters matching active payment gateways (`razorpay`, `cashfree`, `phonepe`, `payu`) cleanly after `POST /api/registrations` allocates `orderId`, prior to calling `POST /api/payments/verify`.

3. **`GET /api/certificates/:code/pdf`**
   - Purpose: Optional server-rendered signed A4 Landscape PDF stream if centrally archived signatures/stamps are preferred alongside client `expo-print` PDF export.
