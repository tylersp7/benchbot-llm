# BenchBot Quick Reference

## 🚀 Most Common Commands

### Start Backend Server (Testing)
```bash
export BENCHBOT_DRY_RUN=true && python3 -m uvicorn benchbot_api:app --reload
```

### Install Python Package
```bash
pip install --break-system-packages package_name
```

### Test Health Endpoint
```bash
curl -s http://localhost:8000/health | python3 -m json.tool
```

### Deploy Backend to Fly.io
```bash
cd /home/sparkstyler/dev/benchbot/backend && fly deploy
```

### Deploy Frontend to Vercel
```bash
git add -A && git commit -m "Deploy frontend" && git push origin main
```

## ⚠️ Critical Notes

1. **ALWAYS use `python3`** not `python`
2. **ALWAYS use `--break-system-packages`** for pip
3. **ALWAYS set `BENCHBOT_DRY_RUN=true`** for testing
4. **uvicorn is NOT in PATH** - use `python3 -m uvicorn`
5. **Health endpoint is `/health`** not `/api/health`

## 📁 Key Paths

- Backend: `/home/sparkstyler/dev/benchbot/backend/`
- Frontend: `/home/sparkstyler/dev/benchbot/frontend/`
- Main API: `benchbot_api.py`
- Config: `config.py`

## 🔧 Environment Variables

```bash
# For testing without OpenAI API
export BENCHBOT_DRY_RUN=true

# For production (needs actual key)
export OPENAI_API_KEY=your_key_here
```

## 🐛 Debugging

### Check if optimizations are loaded
```bash
BENCHBOT_DRY_RUN=true python3 -c "
import benchbot_api
print('Optimizations:', benchbot_api.USE_OPTIMIZATIONS)
"
```

### Test specific import
```bash
BENCHBOT_DRY_RUN=true python3 -c "from config import settings; print('Config OK')"
```

### Kill stuck server
```bash
ps aux | grep uvicorn
kill -9 [PID]
```

## 📊 Performance Testing

### Generate test report (dry run)
```bash
BENCHBOT_DRY_RUN=true python3 test_optimizations.py
```

### Monitor memory usage
```bash
watch -n 1 'ps aux | grep python3 | grep -v grep'
```

## 🔄 Git Operations

### Check status
```bash
git status
```

### Stage and commit
```bash
git add -A
git commit -m "Your message"
```

### Push (triggers frontend deploy)
```bash
git push origin main
```

## 📝 Session Workflow

1. Start: Check `PROJECT_STATE.md` and `SESSION_SUMMARY.md`
2. Test: Use `BENCHBOT_DRY_RUN=true` for all testing
3. Deploy: Backend with `fly deploy`, Frontend auto-deploys on push
4. Document: Update `SESSION_SUMMARY.md` before ending

## 🆘 Common Fixes

### "Module not found"
```bash
pip install --break-system-packages missing_module
```

### "OPENAI_API_KEY required"
```bash
export BENCHBOT_DRY_RUN=true
```

### "uvicorn: command not found"
```bash
python3 -m uvicorn benchbot_api:app --reload
```

### "Permission denied"
```bash
# Use --break-system-packages for pip
pip install --break-system-packages package_name
```