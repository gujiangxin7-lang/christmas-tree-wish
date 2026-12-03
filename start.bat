@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 A Christmas Wish 本地交互服务器...
start "" "http://127.0.0.1:5173"
node server.js
pause
