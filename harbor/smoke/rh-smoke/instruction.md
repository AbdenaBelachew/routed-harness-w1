Complete this task using separate tool turns.

Important:
- Do not create any files other than /app/hello.txt.
- Do not combine the checks below into one command or one tool call.
- Wait for each command to finish before proceeding to the next step.

Step 1: In one tool call, inspect the working directory by running:
pwd

Step 2: In a separate tool call, verify that /app exists:
test -d /app && echo APP_DIRECTORY_OK

Step 3: In another separate tool call, verify that /app/hello.txt does not already exist:
test ! -e /app/hello.txt && echo TARGET_FILE_ABSENT

Step 4: Only after all three checks succeed, create /app/hello.txt containing exactly:
routed

Do not create any other files. Then stop.
