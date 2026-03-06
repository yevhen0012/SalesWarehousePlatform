# MVP Feature Testing Guide

## 🚀 Prerequisites

### 1. Environment Setup
```bash
# Backend Setup
cd /Users/mac/Desktop/MVP/backend
cp .env.example .env
# Edit .env with your actual credentials:
# - DATABASE_URL (Supabase connection)
# - ASSEMBLYAI_API_KEY
# - RINGCENTRAL_CLIENT_ID, RINGCENTRAL_CLIENT_SECRET, RINGCENTRAL_SERVER
# - SESSION_SECRET

# Frontend Setup  
cd /Users/mac/Desktop/MVP/frontend
cp .env.example .env.local
# Edit .env.local:
# - NEXT_PUBLIC_API_BASE_URL=http://localhost:3001
# - NEXT_PUBLIC_RINGCENTRAL_CLIENT_ID
# - NEXT_PUBLIC_RINGCENTRAL_SERVER

# Install Dependencies
npm install (in both backend and frontend)
```

### 2. Database Connection
```bash
cd /Users/mac/Desktop/MVP/backend
npm run db:check  # Verify database connection
npm run db:migrate:deploy  # Apply migrations if needed
```

### 3. Start Services
```bash
# Terminal 1: Start Backend
cd /Users/mac/Desktop/MVP/backend
npm run start:dev

# Terminal 2: Start Frontend  
cd /Users/mac/Desktop/MVP/frontend
npm run dev
```

---

## 🧪 Feature Testing Checklist

### 1. Authentication System

#### 1.1 User Registration & Login
```bash
# Test via Frontend
1. Navigate to http://localhost:3000
2. Click "Sign Up"
3. Enter email, password, create account
4. Verify email verification flow
5. Login with new credentials
6. Test Google OAuth (if configured)
```

#### 1.2 Supabase Email OTP
```bash
# Test Email OTP Login
1. Click "Login with Email OTP"
2. Enter email address
3. Check email for OTP code
4. Enter OTP code to login
5. Verify session creation
```

#### 1.3 RingCentral OAuth
```bash
# Test RingCentral Integration
1. Navigate to Dashboard → Rep Portal → Dialer
2. Click "Connect RingCentral"
3. Should redirect to RingCentral OAuth page
4. Login to RingCentral account
5. Should redirect back to dialer with success
6. Check browser localStorage for RC tokens
7. Verify connection status in UI
```

### 2. User Management & Organizations

#### 2.1 Profile Management
```bash
# Test Profile Features
1. Go to Settings → Profile
2. Update full name, avatar, timezone, currency
3. Save changes
4. Verify updates persist in database
```

#### 2.2 Organization Management
```bash
# Test Organization Features
1. Create new organization (if admin)
2. Invite team members
3. Test different organization roles (admin, member, viewer)
4. Verify role-based access control
```

### 3. RingCentral Call System

#### 3.1 RingOut Calls
```bash
# Test RingOut Functionality
1. Ensure RingCentral is connected
2. Enter phone number in dialer
3. Click "Start Call"
4. Verify RingOut API call succeeds (check backend logs)
5. Check database for new call record with ringcentralCallId
6. Monitor call status updates via webhooks
```

#### 3.2 Call Status Tracking
```bash
# Test Call Lifecycle
1. Start a RingOut call
2. Monitor backend logs for webhook events:
   - Setup/Proceeding status
   - Connected status
   - Disconnected status
3. Verify call record updates in database
4. Check duration calculation
```

#### 3.3 Call Recording
```bash
# Test Recording Integration
1. Complete a call
2. Check if recording URL is populated
3. Test GET /calls/:id/recording endpoint
4. Verify recording download/streaming
```

### 4. Live Transcription System

#### 4.1 AssemblyAI Integration
```bash
# Test Transcription Setup
1. Verify ASSEMBLYAI_API_KEY is set
2. Start a call session
3. Enable microphone in browser
4. Speak and verify real-time transcription appears
5. Check both compliance STT and AI assistant STT
```

#### 4.2 Transcript Storage
```bash
# Test Transcript Persistence
1. During call, verify transcript chunks appear in UI
2. End the call
3. Check database for saved transcripts:
   ```sql
   SELECT * FROM transcripts WHERE call_id = 'your-call-id' ORDER BY timestamp;
   ```
4. Verify speaker labels (rep/customer)
5. Check timestamp accuracy
```

### 5. Compliance System

#### 5.1 Real-time Compliance Checking
```bash
# Test Compliance Evaluation
1. During live call, speak compliance phrases:
   - "Hi, I'm calling from [Company Name]" (should trigger "introduced_company")
   - "I'm calling about our new product" (should trigger "stated_purpose") 
   - "Is now a good time to talk?" (should trigger "asked_consent")
   - "This call is being recorded" (should trigger "recording_disclosure")
2. Watch compliance checklist update in real-time
3. Verify compliance score calculation (0-100)
```

#### 5.2 Violation Detection
```bash
# Test Violation System
1. Add prohibited language rules in database
2. During call, use prohibited words
3. Verify violation appears in UI
4. Check database for violation records:
   ```sql
   SELECT * FROM violations WHERE call_id = 'your-call-id';
   ```
5. Test violation verification workflow
```

#### 5.3 Database Rules
```bash
# Test Organization-Specific Rules
1. Create custom compliance rules via admin panel
2. Test regex patterns work correctly
3. Verify rules apply only to specific organization
4. Test rule activation/deactivation
```

### 6. WebSocket Communication

#### 6.1 Real-time Updates
```bash
# Test WebSocket Features
1. Open browser dev tools → Network → WS
2. Join a call session
3. Verify WebSocket connection to /ws
4. Test real-time transcript updates
5. Test compliance status updates
6. Test multiple users in same call
```

#### 6.2 Connection Handling
```bash
# Test Connection Resilience
1. Start a call
2. Close browser tab abruptly
3. Reopen and rejoin call
4. Verify state recovery
5. Test network interruption handling
```

### 7. API Endpoints Testing

#### 7.1 Authentication Endpoints
```bash
# Test Auth APIs
curl -X POST http://localhost:3001/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'

curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

#### 7.2 RingCentral Endpoints
```bash
# Test RingCentral APIs
# 1. Get auth URL
curl -X GET http://localhost:3001/auth/ringcentral/init/[user-id] \
  -H "Authorization: Bearer [jwt-token]"

# 2. Check connection status
curl -X GET http://localhost:3001/integrations/ringcentral/status \
  -H "Authorization: Bearer [jwt-token]"

# 3. Start RingOut call
curl -X POST http://localhost:3001/calls/ring-out \
  -H "Authorization: Bearer [jwt-token]" \
  -H "Content-Type: application/json" \
  -d '{"to":"+1234567890","from":"+0987654321"}'
```

#### 7.3 Call Management Endpoints
```bash
# Test Call APIs
# 1. Get call list
curl -X GET http://localhost:3001/calls \
  -H "Authorization: Bearer [jwt-token]"

# 2. Get call details
curl -X GET http://localhost:3001/calls/[call-id] \
  -H "Authorization: Bearer [jwt-token]"

# 3. Update call outcome
curl -X PATCH http://localhost:3001/calls/[call-id] \
  -H "Authorization: Bearer [jwt-token]" \
  -H "Content-Type: application/json" \
  -d '{"callOutcome":"successful","callNotes":"Good conversation"}'
```

### 8. Database Testing

#### 8.1 Schema Verification
```bash
# Test Database Schema
cd /Users/mac/Desktop/MVP/backend
npx prisma studio
# Verify all tables exist and relationships work
```

#### 8.2 Data Integrity
```bash
# Test Data Operations
1. Create test user
2. Create test organization
3. Create test call with transcripts
4. Create test compliance rules
5. Verify foreign key constraints
6. Test cascade deletions
```

### 9. Error Handling & Edge Cases

#### 9.1 Network Issues
```bash
# Test Error Scenarios
1. Disconnect internet during call
2. Test AssemblyAI service unavailable
3. Test RingCentral API rate limits
4. Test database connection failures
5. Verify graceful degradation
```

#### 9.2 Input Validation
```bash
# Test Input Validation
1. Invalid phone numbers in RingOut
2. Empty transcript data
3. Malformed compliance rules
4. Invalid JWT tokens
5. SQL injection attempts
```

### 10. Performance Testing

#### 10.1 Load Testing
```bash
# Test System Performance
1. Multiple simultaneous calls
2. Long transcription sessions (30+ minutes)
3. Large transcript data handling
4. Database query performance
5. WebSocket connection limits
```

---

## 🔍 Debugging Tools

### Backend Debugging
```bash
# Check logs
tail -f logs/app.log

# Database queries
npx prisma studio

# API testing
curl -v [endpoint]

# WebSocket testing
wscat -c ws://localhost:3001/ws?token=[jwt]
```

### Frontend Debugging
```bash
# Browser dev tools
1. Network tab: API calls, WebSocket messages
2. Console tab: JavaScript errors, logs
3. Application tab: LocalStorage, cookies
4. Elements tab: UI component inspection
```

### Database Debugging
```sql
-- Check recent activity
SELECT * FROM calls ORDER BY created_at DESC LIMIT 10;
SELECT * FROM transcripts ORDER BY created_at DESC LIMIT 20;
SELECT * FROM violations ORDER BY created_at DESC LIMIT 10;

-- Check RingCentral integration
SELECT * FROM ringcentral_tokens WHERE user_id = 'your-user-id';

-- Check compliance rules
SELECT * FROM compliance_rules WHERE org_id IS NULL; -- Platform rules
SELECT * FROM compliance_rules WHERE org_id = 'your-org-id'; -- Org rules
```

---

## ✅ Success Criteria

### Must Pass
- [ ] User can register and login
- [ ] RingCentral OAuth connects successfully
- [ ] RingOut calls can be initiated
- [ ] Live transcription works during calls
- [ ] Compliance checklist updates in real-time
- [ ] Transcripts are saved to database
- [ ] Violations are detected and stored
- [ ] WebSocket real-time updates work

### Should Pass  
- [ ] Call recordings are accessible
- [ ] Organization management works
- [ ] Custom compliance rules function
- [ ] Error handling is graceful
- [ ] Performance is acceptable

### Nice to Pass
- [ ] AI assistant suggestions work
- [ ] Multi-user call sessions work
- [ ] Mobile responsive design
- [ ] Advanced error recovery

---

## 🚨 Troubleshooting

### Common Issues
1. **Database Connection Failed**: Check DATABASE_URL format and Supabase status
2. **RingCentral OAuth Fails**: Verify client credentials and callback URL
3. **AssemblyAI Not Working**: Check API key and WebSocket connectivity
4. **WebSocket Connection Fails**: Check JWT token and CORS settings
5. **Transcription Not Working**: Verify microphone permissions and audio format

### Log Analysis
```bash
# Key log patterns to watch
[RC RingOut] - RingCentral operations
[AssemblyAI] - Transcription service
[WS Gateway] - WebSocket operations
[Compliance] - Rule evaluation
```

Run through this checklist systematically to ensure all features work correctly!
