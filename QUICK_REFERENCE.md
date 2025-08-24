# BenchBot Quick Reference Guide

## ⚠️ Critical Issue - Fix First!
**The optimization layer isn't loading!** See [HISTORY_ANALYSIS.md](./HISTORY_ANALYSIS.md) for details.

Quick fix:
```bash
pip install pydantic-settings
# Then update config.py line 4 to use: from pydantic_settings import BaseSettings
```

## 🚀 Quick Commands

### Start Development
```bash
# Backend (from /backend directory)
export OPENAI_API_KEY="your-key"
export BENCHBOT_DRY_RUN=false
python3 -m uvicorn benchbot_api:app --reload --port 8000

# Frontend (from /frontend directory)
npm run dev
```

### Test the API
```bash
# Health check
curl http://localhost:8000/health

# Generate report (dry run - no OpenAI needed)
export BENCHBOT_DRY_RUN=true
curl -X POST \
  -F "file=@test.csv" \
  -F "client_name=Test" \
  -F "user=test" \
  "http://localhost:8000/api/generate-report?format=pdf" \
  -o report.pdf
```

### Deploy
```bash
# Backend to Fly.io
cd backend
fly deploy

# Frontend to Vercel (auto-deploys on push)
git push origin main
```

## 📁 Key Files to Know

| File | Purpose | When to Edit |
|------|---------|--------------|
| `benchbot_api.py` | Main API logic | Adding endpoints or changing processing |
| `benchbot_schema.py` | Data models | Changing report structure |
| `benchbot_format.py` | Formatting logic | Adjusting output formatting |
| `CLAUDE.md` | AI assistant guide | Updating project guidelines |
| `PROJECT_STATE.md` | Current state snapshot | After major changes |
| `DECISION_LOG.md` | Architecture decisions | When making design choices |

## 🔧 Common Tasks

### Add a New KPI
1. Update `kpis_for()` in `benchbot_api.py`
2. Add to `METRIC_ORDER` if needed
3. Update formatting in `benchbot_format.py`
4. Document reasoning in function

### Change Chart Style
1. Edit `_generate_charts_internal()` in `benchbot_api.py`
2. Test with timeout protection
3. Update chart descriptions in documentation

### Modify AI Prompt
1. Edit `ai_prompt_for()` in `benchbot_api.py`
2. Test with dry run mode first
3. Document prompt engineering decisions

### Add New Output Format
1. Add format option in `/api/generate-report` endpoint
2. Implement formatting logic
3. Update API documentation
4. Add to README.md

## 🐛 Debugging Checklist

### Chart Issues
- [ ] Check matplotlib errors in logs
- [ ] Verify DataFrame has required columns
- [ ] Test with smaller dataset
- [ ] Check timeout isn't too short

### OpenAI Issues
- [ ] Verify API key is set
- [ ] Check API key has credits
- [ ] Test with BENCHBOT_DRY_RUN=true
- [ ] Review prompt for JSON format

### PDF Issues
- [ ] Ensure DejaVu fonts present
- [ ] Check for Unicode characters
- [ ] Verify chart generation succeeded
- [ ] Test with minimal data

### Performance Issues
- [ ] Check cache hit rate
- [ ] Monitor memory usage
- [ ] Review chart generation time
- [ ] Check for N+1 queries

## 📊 Data Requirements

### Required CSV Columns
- `Date` (YYYY-MM-DD)
- `Channel` (string)
- `Spend` (numeric)
- `Impressions` (numeric)
- `Clicks` (numeric)
- `Leads` (numeric)
- `Conversions` (numeric)

### Calculated Metrics
- `CTR` = Clicks / Impressions
- `CVR` = Conversions / Clicks
- `CPL` = Spend / Leads
- `CPA` = Spend / Conversions

## 🔍 API Endpoints

### Main Endpoints
```
POST /api/generate-report
  Query params:
    - format: json|markdown|pdf|bundle
    - enable_charts: true|false (web only)
    - top_channels: 1-20
    - rank_by: spend|conversions|ctr|cvr|cpl|cpa
  
GET /health
  Returns: System status and cache stats

GET /api/cache/stats
  Returns: Detailed cache metrics

POST /api/cache/clear
  Action: Clears all cached data
```

## 🎯 Current Policies

### Chart Generation
- **PDFs**: Always include charts (as of 2025-01-24)
- **Web/Bundle**: Conditional based on `enable_charts`
- **Timeout**: 5 seconds max for chart generation

### Caching
- **Reports**: 10-minute TTL
- **AI Responses**: 1-hour TTL
- **Strategy**: Content-based hashing

### Error Handling
- **Philosophy**: Fail gracefully
- **Charts fail**: Continue without them
- **AI fails**: Use dry-run response
- **Invalid data**: Clear error messages

## 📈 Performance Targets

| Metric | Target | Current |
|--------|--------|---------|
| Response time | <5s | 3-5s |
| Cache hit rate | >50% | ~40% |
| Chart generation | <2s | 1-2s |
| PDF generation | <1s | <1s |
| Memory usage | <1GB | 200-500MB |

## 🔗 Important Links

- **Production API**: https://benchbot.fly.dev
- **API Docs**: https://benchbot.fly.dev/docs
- **Fly.io Dashboard**: https://fly.io/apps/benchbot
- **GitHub Issues**: https://github.com/anthropics/claude-code/issues

## 💡 Pro Tips

1. **Always test with dry run first** when debugging OpenAI issues
2. **Check SESSION_SUMMARY.md** for recent changes context
3. **Use PROJECT_STATE.md** as your primary reference
4. **Document reasoning** in code comments, not just what
5. **Update DECISION_LOG.md** for architectural choices
6. **Create todos** with TodoWrite tool for complex tasks
7. **Commit documentation** with code changes

---

*Last Updated: 2025-01-24*
*For detailed information, see README.md and ARCHITECTURE.md*