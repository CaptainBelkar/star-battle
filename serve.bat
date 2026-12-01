@echo off
REM Star Battle - serve this folder at http://localhost:8080
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" %*
