# Recommended Free GitHub Apps for BenchBot

This document lists recommended free GitHub Apps that can enhance your BenchBot development workflow.

## ✅ Already Configured

### 1. **Dependabot** (Built-in GitHub Service)
- **Purpose**: Automated dependency updates
- **Status**: ✅ Configured in `.github/dependabot.yml`
- **Benefits**: Keeps npm and pip dependencies up-to-date with security patches

### 2. **CodeQL** (GitHub Advanced Security - Free for Public Repos)
- **Purpose**: Security vulnerability scanning
- **Status**: ✅ Configured in `.github/workflows/codeql.yml`
- **Benefits**: Detects security vulnerabilities in JavaScript/TypeScript and Python code

## 🚀 Recommended Free Apps to Install

### 3. **Codecov** 
- **Purpose**: Code coverage tracking
- **Install**: https://github.com/apps/codecov
- **Benefits**: Track test coverage across frontend and backend
- **Setup**: Add `codecov.yml` configuration file

### 4. **Snyk**
- **Purpose**: Advanced security vulnerability scanning
- **Install**: https://github.com/apps/snyk
- **Benefits**: Deeper security analysis for dependencies and Docker images
- **Free Tier**: Up to 200 tests per month

### 5. **Lighthouse CI**
- **Purpose**: Performance and accessibility monitoring
- **Install**: https://github.com/apps/lighthouse-ci
- **Benefits**: Automated performance audits for your Next.js frontend
- **Setup**: Add lighthouse configuration for frontend testing

### 6. **ImgBot**
- **Purpose**: Automatic image optimization
- **Install**: https://github.com/apps/imgbot
- **Benefits**: Optimizes images in your repository automatically
- **Useful for**: PDF report images, UI assets

### 7. **Renovate**
- **Purpose**: Alternative to Dependabot with more advanced features
- **Install**: https://github.com/apps/renovate
- **Benefits**: More flexible dependency update scheduling and grouping
- **Note**: You can use this instead of or alongside Dependabot

### 8. **All Contributors**
- **Purpose**: Recognize all contributors to your project
- **Install**: https://github.com/apps/allcontributors
- **Benefits**: Automatically maintain a contributors list
- **Setup**: Adds contributor recognition to README

### 9. **WIP**
- **Purpose**: Prevents merging of work-in-progress PRs
- **Install**: https://github.com/apps/wip
- **Benefits**: Blocks PRs with "WIP" or "Draft" in title from being merged
- **Safety**: Prevents accidental merges of incomplete features

### 10. **Delete Merged Branch**
- **Purpose**: Automatically deletes merged branches
- **Install**: https://github.com/apps/delete-merged-branch
- **Benefits**: Keeps repository clean by removing old feature branches
- **Cleanup**: Maintains tidy branch management

## 🛠 Installation Steps

To install any of these apps:

1. Visit the app's GitHub marketplace page
2. Click "Install" or "Set up a plan"
3. Choose your repository (benchbot)
4. Grant necessary permissions
5. Follow app-specific setup instructions

## 📊 Monitoring and Analytics (Optional)

### 11. **Gitpod** (If you want cloud development)
- **Purpose**: Cloud development environment
- **Install**: https://github.com/apps/gitpod-io
- **Benefits**: Instant development environment in the browser
- **Setup**: Add `.gitpod.yml` configuration

### 12. **DeepSource**
- **Purpose**: Code quality and security analysis
- **Install**: https://github.com/apps/deepsource
- **Benefits**: Automated code review for quality issues
- **Free Tier**: Unlimited for open source projects

## 🔧 Next Steps

1. **Priority Apps**: Start with Codecov, Snyk, and ImgBot
2. **Review Permissions**: Each app requests specific repository permissions
3. **Configure**: Some apps may require additional configuration files
4. **Monitor**: Check that apps are working correctly after installation

## 📝 Notes

- All listed apps have free tiers suitable for individual/small team use
- Some apps provide enhanced features for open source projects
- Review each app's privacy policy and permissions before installing
- You can always uninstall apps that don't provide value

---

**Last Updated**: August 2025
**Repository**: BenchBot - AI-Powered Marketing Analytics