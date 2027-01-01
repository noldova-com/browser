# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# Stands in for windows-system.ps1 in windows-input.test.ts: a window's handle is its process id, and every act goes to the output instead of Windows.
# The looks come from the variables LOOKS, the windows under the mouse one after another with the last one staying, FRONT, the one with the keyboard,
# MOVES, how many moves of the mouse Windows takes, and MOUSE, whether the mouse is lost after a move, or a move is
# refused by Windows with an error, or stuck, which the file that STUCK names then shows.
class StandIn {
  static [System.Collections.Queue]$looks = [System.Collections.Queue]::new($env:LOOKS.Split(' '))
  static [int]$moves = [int]$env:MOVES
  static [int]$x
  static [int]$y
  static [void] Tell([string]$act) { [Console]::Out.WriteLine($act) }
  static [bool] SetCursorPos([int]$x, [int]$y) {
    if ($env:MOUSE -eq 'refused') { throw 'Windows refuses the mouse' }
    if ($env:MOUSE -eq 'stuck') { [System.IO.File]::WriteAllText($env:STUCK, ''); [System.Threading.Thread]::Sleep(60000) }
    if ([StandIn]::moves -eq 0) { return $false }
    [StandIn]::moves--; [StandIn]::x = $x; [StandIn]::y = $y
    return $true
  }
  static [bool] IsMouseAt([int]$x, [int]$y) { return $env:MOUSE -ne 'lost' -and [StandIn]::x -eq $x -and [StandIn]::y -eq $y }
  static [IntPtr] WindowAt([int]$x, [int]$y) {
    $look = if ([StandIn]::looks.Count -gt 1) { [StandIn]::looks.Dequeue() } else { [StandIn]::looks.Peek() }
    return [IntPtr][int]$look
  }
  static [IntPtr] GetForegroundWindow() { return [IntPtr][int]$env:FRONT }
  static [uint32] Owner([IntPtr]$window) { return [uint32]$window.ToInt32() }
  static [bool] ShowWindow([IntPtr]$window, [int]$how) { [StandIn]::Tell("minimize $window"); return $true }
  static [void] mouse_event([uint32]$flags, [uint32]$x, [uint32]$y, [uint32]$data, [UIntPtr]$extra) { if ($flags -ne 1) { [StandIn]::Tell($(if ($flags -eq 2) { 'press' } else { 'release' })) } }
  static [void] keybd_event([byte]$key, [byte]$scan, [uint32]$flags, [UIntPtr]$extra) { if ($flags -eq 0) { [StandIn]::Tell("key $key") } }
}
$u = [StandIn]
function Get-Process($Id) { @{ Name = @{ 7 = 'App'; 11 = 'WWAHost'; 12 = 'SearchHost'; 13 = 'Terminal' }[[int]$Id] } }
function Stop-Process($Id, [switch]$Force) { [Console]::Out.WriteLine("end $Id") }
function Start-Sleep($Milliseconds) { }
function Stop-LinuxOffers { [Console]::Out.WriteLine('no Linux offers') }
