# Generates a branded desktop wallpaper with a centred ring + arrow
# pointing to where the Life OS shortcut should sit, then sets it as the background.
# Best-effort: Windows cannot reliably script desktop-icon position, so drag your
# Life OS shortcut into the ring once.

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$W = [int]$bounds.Width
$H = [int]$bounds.Height

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

# White canvas
$g.Clear([System.Drawing.Color]::FromArgb(255, 255, 255, 255))

$cx = [int]($W / 2)
$cy = [int]($H / 2)

# Soft green glow (concentric translucent ellipses) - restrained brand accent
for ($r = 520; $r -ge 80; $r -= 40) {
  $alpha = [int](10 + (520 - $r) / 520 * 26)
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($alpha, 72, 191, 132))
  $g.FillEllipse($brush, $cx - $r, $cy - $r, $r * 2, $r * 2)
  $brush.Dispose()
}

# Crisp ring (the target for the shortcut)
$ringR = 150
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 0, 90, 54), 5)
$g.DrawEllipse($pen, $cx - $ringR, $cy - $ringR, $ringR * 2, $ringR * 2)
$pen.Dispose()

# Arrow pointing down into the ring from above
$arrowPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 0, 90, 54), 5)
$arrowPen.EndCap = [System.Drawing.Drawing2D.LineCap]::ArrowAnchor
$g.DrawLine($arrowPen, $cx, $cy - $ringR - 170, $cx, $cy - $ringR - 30)
$arrowPen.Dispose()

# Labels
$fontTitle = New-Object System.Drawing.Font('Segoe UI Semibold', 30, [System.Drawing.FontStyle]::Regular)
$fontSub = New-Object System.Drawing.Font('Segoe UI', 15, [System.Drawing.FontStyle]::Regular)
$dark = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 2, 2, 2))
$muted = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 91, 102, 96))
$fmt = New-Object System.Drawing.StringFormat
$fmt.Alignment = [System.Drawing.StringAlignment]::Center

$g.DrawString('Life OS', $fontTitle, $dark, $cx, $cy - $ringR - 260, $fmt)
$g.DrawString('Drop your Life OS shortcut here', $fontSub, $muted, $cx, $cy + $ringR + 30, $fmt)

$g.Dispose()

# Save PNG (reference) + BMP (for reliable SystemParametersInfo)
$projBuild = Join-Path $PSScriptRoot '..\build'
$png = Join-Path $projBuild 'wallpaper.png'
$bmpPath = Join-Path $env:APPDATA 'life-os-wallpaper.bmp'
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Save($bmpPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
$bmp.Dispose()

# Set as desktop wallpaper (Fill)
Set-ItemProperty -Path 'HKCU:\Control Panel\Desktop' -Name WallpaperStyle -Value '10'
Set-ItemProperty -Path 'HKCU:\Control Panel\Desktop' -Name TileWallpaper -Value '0'

$sig = @'
using System.Runtime.InteropServices;
public class WallpaperSetter {
  [DllImport("user32.dll", CharSet=CharSet.Auto)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
'@
Add-Type $sig
# 20 = SPI_SETDESKWALLPAPER, 3 = SPIF_UPDATEINIFILE | SPIF_SENDCHANGE
[WallpaperSetter]::SystemParametersInfo(20, 0, $bmpPath, 3) | Out-Null

Write-Output "Wallpaper set. PNG at: $png"
