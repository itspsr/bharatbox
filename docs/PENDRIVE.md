# Portable storage

Copy the extracted executable into a folder you own. Start manually on the matching OS. Keep enough free space for the incoming file and another independent backup. Use local filesystems with reliable locking. Avoid synchronizing a live SQLite database over a network drive. Never start two copies against one folder. Stop, wait for exit, eject using the OS, then unplug. Test a copy on another computer before moving originals.

## Hardware lab · planned, no flashable image

1. Install Debian Live with persistence on a spare USB using a separate machine. Verify the installer checksum and confirm the target by serial number. Keep a second data drive. Never select the existing system disk.
2. On an x86-64 desktop start with the Linux portable archive and a user account. Set the hostname to bharatbox and install avahi-daemon. Check getent hosts bharatbox.local from a second machine. Discovery does not grant access. The inbox still requires its QR.
3. For Pi 3/4/5 start with Raspberry Pi OS Lite 64-bit in Imager. Set a unique user and SSH key. Use a powered enclosure. Test storage, cooling, restart and restore before considering a custom image. This release has no ARM portable binary. Build from source on compatible ARM Linux. Avoid the full stack on Zero 2 W.
4. On Zero 2 W or Radxa verify the exact board has device-mode USB. In a spare lab image enable the board's documented OTG controller and USB Ethernet gadget, connect to the data connector and check a private link from the host. Keep mass storage disabled for mounted data. Avoid powering the board from two sources. Verify address routing before sharing. No hardware validation yet.
5. The optional desktop tray beta polls a previously selected mount while open. Native device events are planned. Treat .bharatbox-drive.json as a hint. Match a paired device and launch only a locally installed verified binary. Never execute code from an inserted disk.

## Tray companion · Untested

Use the separately installed desktop companion with a trusted local copy of Start BharatBox. Enrol a dedicated removable volume once. Leave the tray open. It checks the selected path every four seconds. Choose Stop before system eject. If the tray reports an error, leave the drive connected and check the desktop session. Never pull out a running drive.
