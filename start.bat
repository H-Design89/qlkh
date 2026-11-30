@echo off
title H-Design QLKH - Quan ly Khach hang & Thiet ke Co khi
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8080
pause
