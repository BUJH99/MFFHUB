Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$ActionsScript = Join-Path $PSScriptRoot 'mff-actions.ps1'
$HubBat = Join-Path $RepoRoot 'MFF_HUB.bat'
$DevPort = if ($env:MFF_DEV_PORT) { [int]$env:MFF_DEV_PORT } else { 3700 }
$StudioPort = if ($env:MFF_STUDIO_PORT) { [int]$env:MFF_STUDIO_PORT } else { 3710 }

[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="MFF Data Hub 런처"
        Width="520"
        Height="640"
        MinWidth="480"
        MinHeight="600"
        ResizeMode="CanMinimize"
        WindowStartupLocation="CenterScreen"
        Background="#F4F6F8"
        FontFamily="Pretendard, Segoe UI, Malgun Gothic">
  <Window.Resources>
    <Style x:Key="CardBorder" TargetType="Border">
      <Setter Property="Background" Value="#FFFFFF"/>
      <Setter Property="BorderBrush" Value="#DCE2E8"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="CornerRadius" Value="12"/>
      <Setter Property="Padding" Value="16,14"/>
      <Setter Property="Margin" Value="0,0,0,12"/>
    </Style>
    <Style x:Key="SectionTitle" TargetType="TextBlock">
      <Setter Property="FontSize" Value="12"/>
      <Setter Property="FontWeight" Value="Bold"/>
      <Setter Property="Foreground" Value="#5F6B78"/>
      <Setter Property="Margin" Value="0,0,0,10"/>
    </Style>
    <Style x:Key="BaseBtn" TargetType="Button">
      <Setter Property="Height" Value="38"/>
      <Setter Property="Padding" Value="12,0"/>
      <Setter Property="FontSize" Value="13"/>
      <Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Foreground" Value="#14191F"/>
      <Setter Property="Background" Value="#FFFFFF"/>
      <Setter Property="BorderBrush" Value="#DCE2E8"/>
      <Setter Property="BorderThickness" Value="1"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd"
                    Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="9"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#F3F6F9"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#B8C4D0"/>
              </Trigger>
              <Trigger Property="IsPressed" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#E8EDF2"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="PrimaryBtn" TargetType="Button" BasedOn="{StaticResource BaseBtn}">
      <Setter Property="Height" Value="42"/>
      <Setter Property="FontSize" Value="13.5"/>
      <Setter Property="FontWeight" Value="Bold"/>
      <Setter Property="Foreground" Value="#FFFFFF"/>
      <Setter Property="Background" Value="#08694C"/>
      <Setter Property="BorderBrush" Value="#08694C"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd"
                    Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="9"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#06553D"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#06553D"/>
              </Trigger>
              <Trigger Property="IsPressed" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#054431"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="SoftAccentBtn" TargetType="Button" BasedOn="{StaticResource BaseBtn}">
      <Setter Property="Foreground" Value="#08694C"/>
      <Setter Property="Background" Value="#EDF5F1"/>
      <Setter Property="BorderBrush" Value="#C4DFD2"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd"
                    Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="9"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#E0EFE8"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#9CCBB5"/>
              </Trigger>
              <Trigger Property="IsPressed" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#D2E8DD"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="DangerBtn" TargetType="Button" BasedOn="{StaticResource BaseBtn}">
      <Setter Property="Foreground" Value="#B42318"/>
      <Setter Property="Background" Value="#FFF5F5"/>
      <Setter Property="BorderBrush" Value="#F2C8C5"/>
      <Setter Property="Template">
        <Setter.Value>
          <ControlTemplate TargetType="Button">
            <Border x:Name="Bd"
                    Background="{TemplateBinding Background}"
                    BorderBrush="{TemplateBinding BorderBrush}"
                    BorderThickness="{TemplateBinding BorderThickness}"
                    CornerRadius="9"
                    Padding="{TemplateBinding Padding}">
              <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
            </Border>
            <ControlTemplate.Triggers>
              <Trigger Property="IsMouseOver" Value="True">
                <Setter TargetName="Bd" Property="Background" Value="#FDE8E8"/>
                <Setter TargetName="Bd" Property="BorderBrush" Value="#E5A29D"/>
              </Trigger>
            </ControlTemplate.Triggers>
          </ControlTemplate>
        </Setter.Value>
      </Setter>
    </Style>
    <Style x:Key="MiniBtn" TargetType="Button" BasedOn="{StaticResource BaseBtn}">
      <Setter Property="Height" Value="30"/>
      <Setter Property="Padding" Value="10,0"/>
      <Setter Property="FontSize" Value="11.5"/>
      <Setter Property="Foreground" Value="#4B5766"/>
    </Style>
  </Window.Resources>

  <Grid Margin="18,16,18,14">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
      <RowDefinition Height="Auto"/>
    </Grid.RowDefinitions>

    <!-- Header & Live Status -->
    <Border Grid.Row="0" Style="{StaticResource CardBorder}" Padding="16,14">
      <StackPanel>
        <DockPanel LastChildFill="False">
          <StackPanel DockPanel.Dock="Left">
            <TextBlock Text="MFF DATA HUB" FontSize="17" FontWeight="ExtraBold" Foreground="#14191F"/>
            <TextBlock x:Name="GitText" Text="Git 상태 확인 중..." FontSize="11.5" Foreground="#6B7684" Margin="0,2,0,0"/>
          </StackPanel>
          <Button x:Name="BtnRefresh" DockPanel.Dock="Right" Content="새로고침" Style="{StaticResource MiniBtn}" VerticalAlignment="Center"/>
        </DockPanel>
        <Grid Margin="0,12,0,0">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="*"/>
            <ColumnDefinition Width="10"/>
            <ColumnDefinition Width="*"/>
          </Grid.ColumnDefinitions>
          <Border Grid.Column="0" Background="#F8F9FB" BorderBrush="#E6EBF0" BorderThickness="1" CornerRadius="8" Padding="10,7">
            <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
              <Ellipse x:Name="DevDot" Width="8" Height="8" Fill="#94A3B8" Margin="0,0,7,0"/>
              <TextBlock x:Name="DevStatusText" Text="개발 서버 (:3700) 꺼짐" FontSize="12" FontWeight="SemiBold" Foreground="#3F4B59"/>
            </StackPanel>
          </Border>
          <Border Grid.Column="2" Background="#F8F9FB" BorderBrush="#E6EBF0" BorderThickness="1" CornerRadius="8" Padding="10,7">
            <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
              <Ellipse x:Name="StudioDot" Width="8" Height="8" Fill="#94A3B8" Margin="0,0,7,0"/>
              <TextBlock x:Name="StudioStatusText" Text="Sync Studio (:3710) 꺼짐" FontSize="12" FontWeight="SemiBold" Foreground="#3F4B59"/>
            </StackPanel>
          </Border>
        </Grid>
      </StackPanel>
    </Border>

    <!-- Action Cards -->
    <StackPanel Grid.Row="1">
      <!-- Local Servers -->
      <Border Style="{StaticResource CardBorder}">
        <StackPanel>
          <TextBlock Text="로컬 서버" Style="{StaticResource SectionTitle}"/>
          <Grid>
            <Grid.RowDefinitions>
              <RowDefinition Height="Auto"/>
              <RowDefinition Height="8"/>
              <RowDefinition Height="Auto"/>
            </Grid.RowDefinitions>
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="8"/>
              <ColumnDefinition Width="*"/>
            </Grid.ColumnDefinitions>
            <Button x:Name="BtnDev" Grid.Row="0" Grid.Column="0" Content="개발 서버 켜기 / 열기" Style="{StaticResource SoftAccentBtn}"/>
            <Button x:Name="BtnDevRestart" Grid.Row="0" Grid.Column="2" Content="개발 서버 재시작" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnStudio" Grid.Row="2" Grid.Column="0" Content="Sync Studio 열기" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnStopAll" Grid.Row="2" Grid.Column="2" Content="로컬 서버 모두 끄기" Style="{StaticResource DangerBtn}"/>
          </Grid>
        </StackPanel>
      </Border>

      <!-- Verify & Deploy -->
      <Border Style="{StaticResource CardBorder}">
        <StackPanel>
          <TextBlock Text="검증 · 빌드 · 배포" Style="{StaticResource SectionTitle}"/>
          <Button x:Name="BtnDeploy" Content="빌드 + Cloudflare Pages 바로 배포" Style="{StaticResource PrimaryBtn}" Margin="0,0,0,8"/>
          <Grid>
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="8"/>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="8"/>
              <ColumnDefinition Width="*"/>
            </Grid.ColumnDefinitions>
            <Button x:Name="BtnDeployFull" Grid.Column="0" Content="검증 후 배포" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnCheck" Grid.Column="2" Content="빠른 검증" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnBuild" Grid.Column="4" Content="빌드만" Style="{StaticResource BaseBtn}"/>
          </Grid>
        </StackPanel>
      </Border>

      <!-- Data & Maintenance -->
      <Border Style="{StaticResource CardBorder}" Margin="0">
        <StackPanel>
          <TextBlock Text="데이터 동기화 · 유지보수" Style="{StaticResource SectionTitle}"/>
          <Grid>
            <Grid.RowDefinitions>
              <RowDefinition Height="Auto"/>
              <RowDefinition Height="8"/>
              <RowDefinition Height="Auto"/>
            </Grid.RowDefinitions>
            <Grid.ColumnDefinitions>
              <ColumnDefinition Width="*"/>
              <ColumnDefinition Width="8"/>
              <ColumnDefinition Width="*"/>
            </Grid.ColumnDefinitions>
            <Button x:Name="BtnSyncThanos" Grid.Row="0" Grid.Column="0" Content="Thanosvibs 동기화" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnSyncWb" Grid.Row="0" Grid.Column="2" Content="World Boss 동기화" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnCleanNext" Grid.Row="2" Grid.Column="0" Content=".next 캐시 초기화" Style="{StaticResource BaseBtn}"/>
            <Button x:Name="BtnOpenProd" Grid.Row="2" Grid.Column="2" Content="프로덕션 사이트 열기" Style="{StaticResource BaseBtn}"/>
          </Grid>
        </StackPanel>
      </Border>
    </StackPanel>

    <!-- Footer -->
    <DockPanel Grid.Row="2" Margin="2,10,2,0" LastChildFill="True">
      <StackPanel DockPanel.Dock="Right" Orientation="Horizontal">
        <Button x:Name="BtnMenuBat" Content="메뉴형 .bat" Style="{StaticResource MiniBtn}" Margin="0,0,6,0"/>
        <Button x:Name="BtnInstall" Content="의존성 설치" Style="{StaticResource MiniBtn}" Margin="0,0,6,0"/>
        <Button x:Name="BtnOpenFolder" Content="폴더 열기" Style="{StaticResource MiniBtn}"/>
      </StackPanel>
      <TextBlock x:Name="FooterStatus" Text="준비됨" FontSize="11.5" Foreground="#5F6B78" VerticalAlignment="Center" TextTrimming="CharacterEllipsis" Margin="0,0,10,0"/>
    </DockPanel>
  </Grid>
</Window>
'@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$window = [Windows.Markup.XamlReader]::Load($reader)

$DevDot           = $window.FindName('DevDot')
$DevStatusText    = $window.FindName('DevStatusText')
$StudioDot        = $window.FindName('StudioDot')
$StudioStatusText = $window.FindName('StudioStatusText')
$GitText          = $window.FindName('GitText')
$FooterStatus     = $window.FindName('FooterStatus')

$BtnRefresh       = $window.FindName('BtnRefresh')
$BtnDev           = $window.FindName('BtnDev')
$BtnDevRestart    = $window.FindName('BtnDevRestart')
$BtnStudio        = $window.FindName('BtnStudio')
$BtnStopAll       = $window.FindName('BtnStopAll')
$BtnDeploy        = $window.FindName('BtnDeploy')
$BtnDeployFull    = $window.FindName('BtnDeployFull')
$BtnCheck         = $window.FindName('BtnCheck')
$BtnBuild         = $window.FindName('BtnBuild')
$BtnSyncThanos    = $window.FindName('BtnSyncThanos')
$BtnSyncWb        = $window.FindName('BtnSyncWb')
$BtnCleanNext     = $window.FindName('BtnCleanNext')
$BtnOpenProd      = $window.FindName('BtnOpenProd')
$BtnMenuBat       = $window.FindName('BtnMenuBat')
$BtnInstall       = $window.FindName('BtnInstall')
$BtnOpenFolder    = $window.FindName('BtnOpenFolder')

$brushOn  = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString('#08694C'))
$brushOff = New-Object System.Windows.Media.SolidColorBrush ([System.Windows.Media.ColorConverter]::ConvertFromString('#94A3B8'))

function Set-Footer([string]$Message) {
  $FooterStatus.Text = $Message
}

function Test-PortListening([int]$Port) {
  try {
    $c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return ($null -ne $c)
  } catch {
    return $false
  }
}

function Update-Status {
  $devOn = Test-PortListening -Port $DevPort
  $studioOn = Test-PortListening -Port $StudioPort

  if ($devOn) {
    $DevDot.Fill = $brushOn
    $DevStatusText.Text = "개발 서버 (:$DevPort) 실행 중"
    $BtnDev.Content = '개발 서버 열기 (실행 중)'
  } else {
    $DevDot.Fill = $brushOff
    $DevStatusText.Text = "개발 서버 (:$DevPort) 꺼짐"
    $BtnDev.Content = '개발 서버 켜기 / 열기'
  }

  if ($studioOn) {
    $StudioDot.Fill = $brushOn
    $StudioStatusText.Text = "Sync Studio (:$StudioPort) 실행 중"
  } else {
    $StudioDot.Fill = $brushOff
    $StudioStatusText.Text = "Sync Studio (:$StudioPort) 꺼짐"
  }

  try {
    $branch = (& git -C $RepoRoot rev-parse --abbrev-ref HEAD 2>$null | Out-String).Trim()
    $changes = @(& git -C $RepoRoot status --porcelain 2>$null | Where-Object { $_ -and $_.Trim().Length -gt 0 }).Count
    if ($branch) {
      $GitText.Text = "브랜치: $branch  ·  변경 파일 ${changes}개"
    }
  } catch {
    $GitText.Text = $RepoRoot
  }
}

function Invoke-BgAction([string]$ActionName, [string]$Notice) {
  Set-Footer $Notice
  Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass',
    '-File', $ActionsScript, '-Action', $ActionName
  ) -WorkingDirectory $RepoRoot
}

function Invoke-ConsoleAction([string]$ActionName, [string]$Notice) {
  Set-Footer $Notice
  & powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $ActionsScript -Action $ActionName -SpawnConsole
}

$BtnRefresh.Add_Click({
  Update-Status
  Set-Footer '상태를 새로고침했습니다.'
})

$BtnDev.Add_Click({
  Invoke-BgAction -ActionName 'dev' -Notice "개발 서버(:$DevPort) 실행 / 브라우저 열기 요청..."
})

$BtnDevRestart.Add_Click({
  Invoke-BgAction -ActionName 'dev-restart' -Notice "개발 서버(:$DevPort)를 재시작합니다..."
})

$BtnStudio.Add_Click({
  Invoke-BgAction -ActionName 'studio' -Notice "Sync Studio(:$StudioPort) 실행 / 브라우저 열기 요청..."
})

$BtnStopAll.Add_Click({
  & powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $ActionsScript -Action 'stop-servers'
  Update-Status
  Set-Footer '로컬 서버(3700 / 3710)를 모두 중지했습니다.'
})

$BtnDeploy.Add_Click({
  Invoke-ConsoleAction -ActionName 'deploy' -Notice '빌드 및 Cloudflare Pages 배포 창을 열었습니다.'
})

$BtnDeployFull.Add_Click({
  Invoke-ConsoleAction -ActionName 'deploy-full' -Notice '전체 검증 후 배포 창을 열었습니다.'
})

$BtnCheck.Add_Click({
  Invoke-ConsoleAction -ActionName 'check' -Notice '빠른 검증(타입·테스트·린트) 창을 열었습니다.'
})

$BtnBuild.Add_Click({
  Invoke-ConsoleAction -ActionName 'build' -Notice '프로덕션 빌드 창을 열었습니다.'
})

$BtnSyncThanos.Add_Click({
  Invoke-ConsoleAction -ActionName 'sync-thanosvibs' -Notice 'Thanosvibs 동기화 창을 열었습니다.'
})

$BtnSyncWb.Add_Click({
  Invoke-ConsoleAction -ActionName 'sync-worldboss' -Notice 'World Boss 동기화 창을 열었습니다.'
})

$BtnCleanNext.Add_Click({
  & powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $ActionsScript -Action 'clean-next'
  Update-Status
  Set-Footer 'apps\web\.next 캐시를 초기화했습니다.'
})

$BtnOpenProd.Add_Click({
  Start-Process 'https://mff-data-hub.pages.dev/'
  Set-Footer '프로덕션 사이트를 브라우저에서 열었습니다.'
})

$BtnMenuBat.Add_Click({
  Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "`"$HubBat`"") -WorkingDirectory $RepoRoot
  Set-Footer '메뉴형 터미널 런처(MFF_HUB.bat)를 열었습니다.'
})

$BtnInstall.Add_Click({
  Invoke-ConsoleAction -ActionName 'install' -Notice '의존성 설치(npm install) 창을 열었습니다.'
})

$BtnOpenFolder.Add_Click({
  Start-Process 'explorer.exe' -ArgumentList $RepoRoot
  Set-Footer '프로젝트 폴더를 열었습니다.'
})

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromSeconds(2.5)
$timer.Add_Tick({ Update-Status })
$timer.Start()

$window.Add_Closed({ $timer.Stop() })

Update-Status
$null = $window.ShowDialog()
