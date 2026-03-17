@echo off
echo Starting Chrome with Remote Debugging on port 9222...
echo.
echo Log into Facebook in the browser window that opens.
echo Keep this window open while the scraper is running.
echo.
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="%USERPROFILE%\FacebookChrome"
