# GitHub submission

1. Create an empty GitHub repository. Leave the initialization options unchecked.
2. This project folder has no Git checkout. Open PowerShell in it and run:

```powershell
git init -b main
git add -- .gitignore .prettierrc .prettierignore eslint.config.js package.json package-lock.json tsconfig.json AGENTS.md PROJECT_CONTEXT.md DEVELOPMENT.md README.md TEST_REPORT.md PPT_CONTENT.md DEMO_SCRIPT.md SUBMISSION.md backend frontend packages tests docs
git diff --cached --name-only
git diff --cached --check
```

3. Review the staged list. Confirm it excludes `.env`, `backend/.data`, signing keys, workspace data, local tool settings, dependencies and build outputs. `backend/.env.example` is a template.
4. Commit and push after reviewing the staged files. Replace the remote URL with your repository URL.

```powershell
git commit -m "Submit StateFlow for SNH-WD-01"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPO.git
git push -u origin main
```

5. Open the repository on GitHub and confirm it contains the README, test report, presentation content and demo script. Replace the participant name placeholder in your presentation and record the demo. Submit the repository URL, presentation and video using the event portal's fields. Check that judges can open any submitted links.
