# Generate Android launcher resources. With no arguments, use the existing source art.
# After choosing a store icon, add -Candidate A or -Candidate B.
param(
    [ValidateSet('A', 'B')]
    [string]$Candidate,

    [switch]$BannerOnly
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$res = Join-Path $PSScriptRoot 'android\app\src\main\res'
$sourcePath = Join-Path $PSScriptRoot 'art\workshop-source.png'
$markSize = 300
$adaptiveColor = [System.Drawing.Color]::FromArgb(20, 34, 61)
if ($Candidate) {
    $art = Join-Path $PSScriptRoot 'art\store'
    $name = if ($Candidate -eq 'A') { 'A-fullbody' } else { 'B-closeup' }
    $sourcePath = Join-Path $art "icon-$name-512.png"
    $foregroundPath = Join-Path $art "icon-$name-512-transparent.png"
    $bannerPath = Join-Path $art 'tv-banner-candidate-320x180.png'
    foreach ($asset in @($sourcePath, $foregroundPath, $bannerPath)) {
        if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) {
            throw "Missing $asset. Run npm run store:art first."
        }
    }
    # Keep the wide silhouette within the circular safe area of the 432px adaptive layer.
    $markSize = 256
    $adaptiveColor = [System.Drawing.Color]::FromArgb(180, 229, 220)
}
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
        $path.Dispose()
    }
    $g.DrawImage($source, 0, 0, $size, $size)
    $g.Dispose()
    return $bmp
}

# Fire / Android TV home-screen banner at the required 320 x 180 pixels.
function Write-TvBanner {
    $target = Join-Path $res 'drawable-nodpi\tv_banner.png'
    if ($Candidate) {
        Copy-Item -LiteralPath $bannerPath -Destination $target -Force
        return
    }
    $brandPath = Join-Path (Split-Path -Parent $PSScriptRoot) 'brand.json'
    $workshopName = (Get-Content -LiteralPath $brandPath -Encoding UTF8 -Raw | ConvertFrom-Json).workshopName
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
    $lines = $workshopName -split ' (?=\S+$)'
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $fontSize = 34
    $titleFont = New-Object System.Drawing.Font 'Arial', $fontSize, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $widest = ($lines | ForEach-Object { $g.MeasureString($_, $titleFont).Width } | Measure-Object -Maximum).Maximum
    if ($widest -gt 180) {
        $titleFont.Dispose()
        $fontSize = [Math]::Floor($fontSize * 180 / $widest)
        $titleFont = New-Object System.Drawing.Font 'Arial', $fontSize, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    }
    $y = if ($lines.Count -eq 1) { 69 } else { 52 }
    $g.DrawString($lines[0], $titleFont, [System.Drawing.Brushes]::White, 221, $y, $format)
    if ($lines.Count -gt 1) { $g.DrawString($lines[1], $titleFont, $gold, 221, ($y + 36), $format) }
    $format.Dispose()
    $titleFont.Dispose()
    $gold.Dispose()
    $blue.Dispose()
    $g.Dispose()
    Save-Png $banner $target
    $banner.Dispose()
}

if ($BannerOnly) {
    Write-TvBanner
    $source.Dispose()
    return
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

# Adaptive icon layers, with the mark inside Android's safe area.
$layerSize = 432
$foreground = New-Object System.Drawing.Bitmap $layerSize, $layerSize, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$fg = [System.Drawing.Graphics]::FromImage($foreground)
$fg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$fg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$fg.Clear([System.Drawing.Color]::Transparent)
$foregroundArt = $foregroundPath
if ($Candidate -eq 'B') {
    # The close-up is cropped at its edges, so use the opaque icon and cover the whole visible
    # 288px (72dp) mask area plus a little bleed; no cut edge can then show inside any launcher shape.
    $markSize = 312
    $foregroundArt = $sourcePath
}
$offset = [int](($layerSize - $markSize) / 2)
$mark = if ($Candidate) { [System.Drawing.Bitmap]::FromFile($foregroundArt) } else { $source }
$fg.DrawImage($mark, $offset, $offset, $markSize, $markSize)
if ($Candidate) { $mark.Dispose() }
$fg.Dispose()
Save-Png $foreground (Join-Path $res 'drawable-nodpi\ic_launcher_foreground.png')
$foreground.Dispose()

$background = New-Object System.Drawing.Bitmap 432, 432
$bg = [System.Drawing.Graphics]::FromImage($background)
$bg.Clear($adaptiveColor)
$bg.Dispose()
Save-Png $background (Join-Path $res 'drawable-nodpi\ic_launcher_background.png')
$background.Dispose()

Write-TvBanner
$source.Dispose()
