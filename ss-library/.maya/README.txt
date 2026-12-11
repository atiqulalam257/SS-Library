This folder is created by Maya (coding_agent).

- dev-server.log — appears when Maya runs `npm run dev` (or similar) for this project. That server runs in a hidden subprocess, NOT in the VS Code terminal, so errors show here.
- If this file exists but dev-server.log is missing: ask Maya to run_server or switch_run_project.
- If you deleted .maya/.vscode: Maya recreates .maya here on the next coding_task; .vscode/tasks.json is restored when HunterCode starts if MAYA_HUNTERCODE_VSCODE_TASK is true.
