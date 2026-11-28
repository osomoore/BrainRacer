# Generate Android launcher artwork from the game's existing launcher icon.
# Run from any directory: powershell -ExecutionPolicy Bypass -File native/make-icons.ps1
Add-Type -AssemblyName System.Drawing

$res = Join-Path $PSScriptRoot 'android\app\src\main\res'
$sourcePath = Join-Path $PSScriptRoot 'art\workshop-source.png'
$source = [System.Drawing.Bitmap]::FromFile($sourcePath)

function Save-Png([System.Drawing.Bitmap]$bitmap, [string]$path) {
    New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
    $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
}

function Draw-Icon([int]$size, [bool]$round) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear([System.Drawing.Color]::Transparent)
    if ($round) {
        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $path.AddEllipse(0, 0, $size, $size)
        $g.SetClip($path)
    }
    $g.DrawImage($source, 0, 0, $size, $size)
    $g.Dispose()
    return $bmp
}

# Legacy launcher assets for older Android TV launchers.
$densities = @(@('mdpi',48), @('hdpi',72), @('xhdpi',96), @('xxhdpi',144), @('xxxhdpi',192))
foreach ($density in $densities) {
    $name = $density[0]
    $size = [int]$density[1]
    $square = Draw-Icon $size $false
    Save-Png $square (Join-Path $res "mipmap-$name\ic_launcher.png")
    $square.Dispose()
    $round = Draw-Icon $size $true
    Save-Png $round (Join-Path $res "mipmap-$name\ic_launcher_round.png")
    $round.Dispose()
}

# Adaptive icon layers, with the existing mark inside Android's safe area.
$layerSize = 432
$foreground = New-Object System.Drawing.Bitmap $layerSize, $layerSize, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$fg = [System.Drawing.Graphics]::FromImage($foreground)
$fg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$fg.Clear([System.Drawing.Color]::Transparent)
$markSize = 300
$offset = [int](($layerSize - $markSize) / 2)
$fg.DrawImage($source, $offset, $offset, $markSize, $markSize)
$fg.Dispose()
Save-Png $foreground (Join-Path $res 'drawable-nodpi\ic_launcher_foreground.png')
$foreground.Dispose()

$background = New-Object System.Drawing.Bitmap 432, 432
$bg = [System.Drawing.Graphics]::FromImage($background)
$bg.Clear([System.Drawing.Color]::FromArgb(20, 34, 61))
$bg.Dispose()
Save-Png $background (Join-Path $res 'drawable-nodpi\ic_launcher_background.png')
$background.Dispose()

# Fire / Android TV home-screen banner at the required 320 x 180 pixels.
$banner = New-Object System.Drawing.Bitmap 320, 180
$g = [System.Drawing.Graphics]::FromImage($banner)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear([System.Drawing.Color]::FromArgb(11, 30, 74))
$gold = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 205, 55))
$blue = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(44, 137, 255))
$g.FillRectangle($blue, 0, 0, 320, 7)
$g.FillRectangle($gold, 0, 171, 320, 9)
$g.DrawImage($source, 12, 30, 118, 118)
$titleFont = New-Object System.Drawing.Font 'Arial', 31, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$white = [System.Drawing.Brushes]::White
$g.DrawString('Adventure', $titleFont, $white, 136, 53)
$g.DrawString('Workshop', $titleFont, $gold, 136, 87)
$titleFont.Dispose()
$gold.Dispose()
$blue.Dispose()
$g.Dispose()
Save-Png $banner (Join-Path $res 'drawable-nodpi\tv_banner.png')
$banner.Dispose()
$source.Dispose()
