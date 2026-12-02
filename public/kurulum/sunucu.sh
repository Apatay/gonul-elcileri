#!/usr/bin/env bash
# Gönül Elçileri — sunucu kurulumu (Debian / Ubuntu)
# Kullanım (root olarak):
#   curl -fsSL https://gonul-elcileri.abdulkadirapatay.workers.dev/kurulum/sunucu.sh -o kurulum.sh && bash kurulum.sh
#
# Kurulanlar:
#   - Node.js 22, Caddy (otomatik HTTPS), git, sqlite3, ufw güvenlik duvarı, otomatik güvenlik güncellemeleri
#   - Uygulama: /opt/gonul-elcileri/app  (kullanıcı: gonul, root değil)
#   - Veritabanı ve fotoğraflar: /var/lib/gonul-elcileri
#   - Servis: gonul-elcileri (systemd), yalnızca 127.0.0.1:8787'de dinler; dışarıya Caddy açılır
#   - GitHub'daki main dalına gelen her değişiklik 5 dakika içinde kendiliğinden yayına girer
#   - Her gece 03:30'da veritabanı yedeği: /var/backups/gonul-elcileri (14 gün saklanır)
# Betik tekrar çalıştırılabilir; var olan veriye dokunmaz.

set -euo pipefail

REPO="git@github.com:Apatay/gonul-elcileri.git"
APP_USER="gonul"
APP_HOME="/opt/gonul-elcileri"
APP_DIR="$APP_HOME/app"
DATA_DIR="/var/lib/gonul-elcileri"
BACKUP_DIR="/var/backups/gonul-elcileri"
PORT=8787

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33m!!  %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mHATA: %s\033[0m\n' "$*"; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Bu betik root olarak çalıştırılmalı."
. /etc/os-release
case "${ID:-}${ID_LIKE:-}" in *debian*|*ubuntu*) ;; *) die "Yalnızca Debian / Ubuntu destekleniyor (bulunan: ${PRETTY_NAME:-bilinmiyor})." ;; esac

PUBLIC_IP="$(curl -fsS4 --max-time 10 https://api.ipify.org || hostname -I | awk '{print $1}')"
TEST_HOST="$(echo "$PUBLIC_IP" | tr . -).sslip.io"

# ---------- alan adı ----------
DOMAIN="${DOMAIN:-}"
if [ -z "$DOMAIN" ] && [ -t 0 ]; then
  echo
  echo "Sitenin alan adını yazın (ör. gonulelcileri.org)."
  echo "Alan adı henüz bu sunucuya yönlendirilmediyse boş bırakıp Enter'a basın;"
  echo "site önce https://$TEST_HOST adresinde açılır, alan adını sonra ekleriz."
  read -r -p "Alan adı: " DOMAIN
fi
DOMAIN="$(echo "$DOMAIN" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##; s#^www\.##')"

say "Sistem paketleri kuruluyor"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ca-certificates gnupg ufw sqlite3 unattended-upgrades openssh-client iproute2

# ---------- bellek: 2 GB'tan azsa takas alanı ----------
MEM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ "$MEM_MB" -lt 2000 ] && ! swapon --show | grep -q .; then
  say "Bellek ${MEM_MB} MB; 2 GB takas alanı ekleniyor"
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------- Node.js 22 ----------
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  say "Node.js 22 kuruluyor"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

# ---------- Caddy (otomatik HTTPS) ----------
if ! command -v caddy >/dev/null; then
  say "Caddy kuruluyor"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

# ---------- uygulama kullanıcısı ve klasörler ----------
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_HOME" --create-home --shell /bin/bash "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 750 "$APP_HOME" "$DATA_DIR"
install -d -o root -g root -m 700 "$BACKUP_DIR"

# ---------- GitHub erişimi (salt okunur dağıtım anahtarı) ----------
KEY="$APP_HOME/.ssh/id_ed25519"
if [ ! -f "$KEY" ]; then
  runuser -u "$APP_USER" -- mkdir -p "$APP_HOME/.ssh" && chmod 700 "$APP_HOME/.ssh"
  runuser -u "$APP_USER" -- ssh-keygen -t ed25519 -N '' -C "gonul-sunucu-$(hostname)" -f "$KEY" >/dev/null
fi
runuser -u "$APP_USER" -- bash -c "ssh-keyscan -t ed25519 github.com >> $APP_HOME/.ssh/known_hosts 2>/dev/null; sort -u -o $APP_HOME/.ssh/known_hosts $APP_HOME/.ssh/known_hosts"
if ! runuser -u "$APP_USER" -- git ls-remote "$REPO" >/dev/null 2>&1; then
  echo
  echo "────────────────────────────────────────────────────────────────────"
  echo " Aşağıdaki satırı olduğu gibi kopyalayıp Claude'a gönderin."
  echo " (Bu bir şifre değil; sunucunun kodu GitHub'dan salt okunur indirmesi için.)"
  echo
  cat "$KEY.pub"
  echo "────────────────────────────────────────────────────────────────────"
  printf "GitHub erişimi bekleniyor"
  until runuser -u "$APP_USER" -- git ls-remote "$REPO" >/dev/null 2>&1; do printf '.'; sleep 10; done
  echo " tamam."
fi

# ---------- kod ----------
if [ -d "$APP_DIR/.git" ]; then
  say "Kod güncelleniyor"
  runuser -u "$APP_USER" -- git -C "$APP_DIR" fetch -q origin main
  runuser -u "$APP_USER" -- git -C "$APP_DIR" reset -q --hard origin/main
else
  say "Kod indiriliyor"
  runuser -u "$APP_USER" -- git clone -q --branch main "$REPO" "$APP_DIR"
fi
say "Bağımlılıklar kuruluyor (birkaç dakika sürebilir)"
runuser -u "$APP_USER" -- bash -c "cd $APP_DIR && npm ci --no-audit --no-fund --loglevel=error"

# ---------- servis ----------
HOSTNAME_FOR_APP="${DOMAIN:-$TEST_HOST}"
say "Servis kuruluyor"
cat > /etc/systemd/system/gonul-elcileri.service <<EOF
[Unit]
Description=Gönül Elçileri sitesi
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=WRANGLER_SEND_METRICS=false
Environment=CI=1
ExecStart=$APP_DIR/node_modules/.bin/wrangler dev --ip 127.0.0.1 --port $PORT --persist-to $DATA_DIR --local-upstream $HOSTNAME_FOR_APP --upstream-protocol https --show-interactive-dev-session=false --live-reload=false
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=$APP_HOME $DATA_DIR

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now gonul-elcileri
systemctl restart gonul-elcileri

# ---------- Caddy ----------
SITES="$TEST_HOST"
[ -n "$DOMAIN" ] && SITES="$DOMAIN, www.$DOMAIN, $TEST_HOST"
cat > /etc/caddy/Caddyfile <<EOF
# Gönül Elçileri — kurulum betiği tarafından yazıldı
$SITES {
	encode zstd gzip
	request_body {
		max_size 50MB
	}
	@www host www.$DOMAIN
	redir @www https://$DOMAIN{uri} permanent
	reverse_proxy 127.0.0.1:$PORT {
		header_up CF-Connecting-IP {remote_host}
		header_up -X-Real-IP
	}
	header {
		Strict-Transport-Security "max-age=31536000"
		-Server
	}
}
EOF
[ -z "$DOMAIN" ] && sed -i '/@www host www\./d; /redir @www/d' /etc/caddy/Caddyfile
caddy fmt --overwrite /etc/caddy/Caddyfile >/dev/null 2>&1 || true
caddy validate --config /etc/caddy/Caddyfile >/dev/null
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

# ---------- güvenlik duvarı ----------
say "Güvenlik duvarı: yalnızca SSH, 80 ve 443 açık"
SSH_PORTS="$(ss -tlnpH 2>/dev/null | awk '/sshd/ {n=split($4,a,":"); print a[n]}' | sort -u)"
[ -n "$SSH_PORTS" ] || SSH_PORTS=22
for p in $SSH_PORTS; do ufw allow "$p/tcp" >/dev/null; done
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null

# ---------- otomatik güvenlik güncellemeleri ----------
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF

# ---------- GitHub'dan otomatik güncelleme (5 dakikada bir) ----------
cat > /usr/local/bin/gonul-guncelle <<EOF
#!/usr/bin/env bash
# main dalında yeni bir değişiklik varsa indirip servisi yeniden başlatır
set -euo pipefail
cd $APP_DIR
runuser -u $APP_USER -- git fetch -q origin main
[ "\$(runuser -u $APP_USER -- git rev-parse HEAD)" = "\$(runuser -u $APP_USER -- git rev-parse origin/main)" ] && exit 0
OLD_LOCK=\$(sha1sum package-lock.json | cut -d' ' -f1)
runuser -u $APP_USER -- git reset -q --hard origin/main
[ "\$OLD_LOCK" = "\$(sha1sum package-lock.json | cut -d' ' -f1)" ] || runuser -u $APP_USER -- npm ci --no-audit --no-fund --loglevel=error
systemctl restart gonul-elcileri
logger -t gonul-guncelle "yayına alındı: \$(runuser -u $APP_USER -- git log -1 --format='%h %s')"
EOF
chmod 755 /usr/local/bin/gonul-guncelle

# ---------- gece yedeği ----------
cat > /usr/local/bin/gonul-yedek <<EOF
#!/usr/bin/env bash
# Veritabanının (fotoğraflar dahil) tutarlı kopyasını alır; 14 günden eskileri siler
set -euo pipefail
DEST=$BACKUP_DIR/\$(date +%F_%H%M)
mkdir -p "\$DEST"
find $DATA_DIR -path '*D1DatabaseObject*' -name '*.sqlite' ! -name 'metadata.sqlite' | while read -r f; do
  sqlite3 "\$f" ".backup '\$DEST/\$(basename "\$f")'"
done
gzip -f "\$DEST"/*.sqlite 2>/dev/null || true
find $BACKUP_DIR -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
logger -t gonul-yedek "yedek alındı: \$DEST"
EOF
chmod 755 /usr/local/bin/gonul-yedek

for name in guncelle yedek; do
  cat > /etc/systemd/system/gonul-$name.service <<EOF
[Unit]
Description=Gönül Elçileri $name
[Service]
Type=oneshot
ExecStart=/usr/local/bin/gonul-$name
EOF
done
cat > /etc/systemd/system/gonul-guncelle.timer <<'EOF'
[Unit]
Description=Gönül Elçileri: GitHub'dan otomatik güncelleme
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/gonul-yedek.timer <<'EOF'
[Unit]
Description=Gönül Elçileri: gece yedeği
[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now gonul-guncelle.timer gonul-yedek.timer >/dev/null

# ---------- kontrol ----------
say "Uygulamanın açılması bekleniyor"
for i in $(seq 1 40); do
  curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" && break
  sleep 3
done
curl -fsS -o /dev/null "http://127.0.0.1:$PORT/" || { journalctl -u gonul-elcileri -n 40 --no-pager; die "Uygulama açılmadı (yukarıdaki kayıtlara bakın)."; }

SETUP_CODE="$(grep -o '"SETUP_CODE": *"[^"]*"' "$APP_DIR/wrangler.jsonc" | sed -E 's/.*"([^"]*)"$/\1/')"
echo
echo "════════════════════════════════════════════════════════════════════"
echo " KURULUM TAMAMLANDI"
echo
echo " Test adresi : https://$TEST_HOST"
[ -n "$DOMAIN" ] && echo " Asıl adres  : https://$DOMAIN  (alan adının A kaydı $PUBLIC_IP olmalı)"
echo " Panel       : /panel   (ilk kurulum kodu: $SETUP_CODE)"
echo
echo " Sonraki adım: eski sitede Panel > Yedek > Yedek indir;"
echo "               yeni sitede ilk yöneticiyi oluşturup Panel > Yedek > Yedekten geri yükle."
echo
echo " Faydalı komutlar:"
echo "   systemctl status gonul-elcileri      # servis durumu"
echo "   journalctl -u gonul-elcileri -f      # canlı kayıtlar"
echo "   gonul-guncelle                       # GitHub'dan hemen güncelle"
echo "   gonul-yedek                          # hemen yedek al ($BACKUP_DIR)"
echo
echo " GÜVENLİK: root şifresini değiştirmeyi unutmayın:  passwd"
echo "════════════════════════════════════════════════════════════════════"
