@echo off
title BIT Laundry Slot Booking
cd /d "%~dp0"
echo.
echo  Starting BIT Laundry Slot Booking...
echo.
node server.js --open
echo.
echo  Server stopped. Press any key to close.
pause >nul
