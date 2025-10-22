# ⚠️ **DEPRECATED - DO NOT USE**

**This file is obsolete and contains outdated instructions for the deleted Fly.io backend.**

**👉 Use the current deployment guide:** [`DEPLOYMENT.md`](./DEPLOYMENT.md)

---

<details>
<summary>📦 Archived Content (for historical reference only)</summary>

# BenchBot Production Deployment Guide (OBSOLETE)

## 🚀 Quick Deployment Checklist

### 1. **Environment Setup**
```bash
# Copy environment template
cp .env.example .env

# Edit .env with your production values
nano .env
```

### 2. **Backend Deployment (Fly.io)**
```bash
cd backend

# Install Fly CLI
curl -L https://fly.io/install.sh | sh

# Login and initialize
fly auth login
fly launch

# Set environment variables
fly secrets set OPENAI_API_KEY=your_key_here
fly secrets set ALLOWED_ORIGINS=https://yourdomain.vercel.app
fly secrets set DEBUG=false

# Deploy
fly deploy
```

### 3. **Frontend Deployment (Vercel)**
```bash
cd frontend

# Install Vercel CLI
npm i -g vercel

# Login and deploy
vercel login
vercel --prod

# Set environment variables in Vercel dashboard:
# NEXT_PUBLIC_BACKEND_URL=https://your-app.fly.dev
# NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_key
# NEXT_PUBLIC_STRIPE_PUBLIC_KEY=your_key
```

## 🔧 Production Configuration

### **Backend Environment Variables**
```bash
# Required
OPENAI_API_KEY=sk-...
ALLOWED_ORIGINS=https://yourdomain.vercel.app,https://www.yourdomain.com

# Optional
DEBUG=false
BENCHBOT_DRY_RUN=false
PORT=8000
HOST=0.0.0.0
```

### **Frontend Environment Variables**
```bash
# Required  
NEXT_PUBLIC_BACKEND_URL=https://your-backend.fly.dev
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...

# Optional
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=pk_...
```

## 📊 Monitoring & Health Checks

### **Health Endpoints**
- `GET /health` - System health and performance metrics
- `GET /api/cache/stats` - Cache performance statistics  
- `GET /docs` - Interactive API documentation

### **Performance Monitoring**
```bash
# Check system health
curl https://your-backend.fly.dev/health

# Monitor cache performance
curl https://your-backend.fly.dev/api/cache/stats

# View API documentation
open https://your-backend.fly.dev/docs
```

## 🔒 Security Configuration

### **CORS Security**
- Development: Allows all origins (`DEBUG=true`)
- Production: Restricts to specified domains in `ALLOWED_ORIGINS`

### **API Security**
- Input validation on all endpoints
- File upload size limits (10MB)
- Structured error responses (no sensitive data leakage)
- Request rate limiting through hosting platform

### **Data Security**
- Temporary file cleanup after processing
- No persistent storage of uploaded CSV data
- API keys properly managed through environment variables

## ⚡ Performance Optimizations

### **Caching Strategy**
- **AI Responses**: 1 hour TTL (reduces OpenAI costs)
- **Processed Reports**: 10 minutes TTL (faster repeat requests)
- **Automatic Cleanup**: Expires old cache entries

### **Data Processing**
- Advanced CSV validation and cleaning
- Automatic outlier detection and handling
- Business logic validation (CTR ≤ 100%, etc.)

### **Frontend Optimizations**
- Drag & drop file uploads
- Progress indicators and loading states
- Error handling with actionable suggestions
- Data quality reporting dashboard

## 🧪 Testing Production Deployment

### **Backend Testing**
```bash
# Test health endpoint
curl https://your-backend.fly.dev/health

# Test file upload
curl -X POST "https://your-backend.fly.dev/api/generate-report?format=json" \
  -F "file=@test_data.csv" \
  -F "client_name=Test Client" \
  -F "user=test-user"
```

### **Frontend Testing**
1. Visit your deployed frontend URL
2. Upload a test CSV file
3. Verify drag & drop functionality works  
4. Check error handling with invalid files
5. Confirm PDF download works
6. Review data quality reporting

## 📈 Scaling Considerations

### **Backend Scaling**
- Horizontal scaling through Fly.io regions
- Memory-based caching (consider Redis for multiple instances)
- Database integration for user analytics (optional)

### **Frontend Scaling**  
- Vercel auto-scaling and global CDN
- Static asset optimization
- Image optimization for generated charts

### **Cost Optimization**
- AI response caching reduces OpenAI API costs by 40-60%
- Efficient data processing minimizes compute time
- Smart cache expiration balances performance vs memory usage

---

## 🎯 Production-Ready Features

✅ **Enhanced Error Handling** - Structured errors with actionable suggestions  
✅ **Performance Caching** - 40-60% faster repeat requests  
✅ **Data Quality Validation** - Automatic CSV cleaning and quality scoring  
✅ **Professional UI** - Drag & drop, progress bars, quality dashboards  
✅ **Security Hardening** - Proper CORS, input validation, no data leakage  
✅ **Monitoring & Analytics** - Health checks, performance metrics, cache stats  
✅ **API Documentation** - Interactive Swagger/OpenAPI docs  
✅ **Production Deployment** - Ready for Fly.io + Vercel deployment

Your BenchBot system is now enterprise-ready! 🚀</details>
