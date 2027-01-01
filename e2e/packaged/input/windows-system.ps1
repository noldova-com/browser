# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# The calls of Windows that windows.ps1 makes.
$members = '
[StructLayout(LayoutKind.Sequential)] public struct Place { public int X; public int Y; }
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint x, uint y, uint data, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
[DllImport("user32.dll")] public static extern short VkKeyScan(char c);
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr w, out uint pid);
[DllImport("user32.dll")] public static extern bool GetCursorPos(out Place p);
[DllImport("user32.dll")] public static extern System.IntPtr WindowFromPoint(Place p);
[DllImport("user32.dll")] public static extern System.IntPtr GetAncestor(System.IntPtr w, uint which);
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr w, int how);
public static System.IntPtr WindowAt(int x, int y) { Place p; p.X = x; p.Y = y; return GetAncestor(WindowFromPoint(p), 2); }
public static bool IsMouseAt(int x, int y) { Place p; return GetCursorPos(out p) && p.X == x && p.Y == y; }
public static uint Owner(System.IntPtr w) { uint pid; GetWindowThreadProcessId(w, out pid); return pid; }'
$u = Add-Type -Namespace Noldova -Name Input -MemberDefinition $members -PassThru | Where-Object Name -eq 'Input'
[void]$u::SetProcessDPIAware()
# GitHub's own agent on a Windows arm64 machine looks for Windows' Linux every minute or two, and since it isn't installed there, each look opens a
# window that offers to install it, over whatever is there. From now on such a look ends at once as a failed one, until the machine is gone. It is a
# setting of the whole machine, so it does nothing on any other than GitHub's own, whoever calls it.
function Stop-LinuxOffers {
  if ($env:RUNNER_ENVIRONMENT -cne 'github-hosted') { return }
  $key = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\wsl.exe'
  [void](New-Item $key -Force -ErrorAction Stop)
  Set-ItemProperty $key Debugger "$env:SystemRoot\System32\where.exe /q" -ErrorAction Stop
  Get-Process wsl -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}
