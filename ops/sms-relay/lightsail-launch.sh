#!/bin/bash
# parah maths · 문자 중계 서버 (AWS Lightsail 서울, Ubuntu 24.04)
# 문자 전송자격인증제(2026-11-11)로 솔라피 문자 API 는 등록한 고정 공인 IP 에서만 받는다.
# Vercel 은 고정 IP 가 없으므로, 이 서버(고정 IP)가 앱의 문자 요청을 솔라피로 그대로 넘긴다.
#  - 넘기는 길은 하나뿐: POST /messages/v4/send-many/fast, 머리 X-Relay-Token 이 맞을 때만
#  - 솔라피 키는 이 서버에 없다. 서명은 앱(Vercel)이 만들고 이 서버는 전달만 한다
#  - 주소는 https://<고정IP 점을 줄표로>.sslip.io (Caddy 가 인증서를 스스로 받는다)
# Lightsail 인스턴스를 만들 때 '시작 스크립트'에 통째로 붙여 넣는다. 다시 붙여 실행해도 안전하다.
set -u
TOKEN="__RELAY_TOKEN__"

for i in $(seq 1 30); do
  apt-get update -y && DEBIAN_FRONTEND=noninteractive apt-get install -y caddy curl && break
  sleep 10
done

mkdir -p /etc/parah
printf '%s' "$TOKEN" > /etc/parah/token
chmod 600 /etc/parah/token

cat > /usr/local/bin/parah-relay-config <<'EOF'
#!/bin/bash
# 켤 때마다 지금 공인 IP 로 주소를 다시 정한다(고정 IP 를 붙인 뒤 '다시 시작'하면 맞춰진다)
IP=$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')
[ -n "$IP" ] || exit 1
HOST="${IP//./-}.sslip.io"
TOKEN=$(cat /etc/parah/token)
cat > /etc/caddy/Caddyfile <<CADDY
$HOST {
	@send {
		method POST
		path /messages/v4/send-many/fast
		header X-Relay-Token $TOKEN
	}
	handle @send {
		reverse_proxy https://api.solapi.com {
			header_up Host api.solapi.com
			header_up -X-Relay-Token
			transport http {
				tls_server_name api.solapi.com
			}
		}
	}
	handle {
		respond "parah relay ok · $HOST" 403
	}
}
CADDY
echo "https://$HOST" > /etc/parah/url
EOF
chmod +x /usr/local/bin/parah-relay-config

mkdir -p /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/parah.conf <<'EOF'
[Service]
ExecStartPre=/usr/local/bin/parah-relay-config
EOF
systemctl daemon-reload
systemctl enable caddy
systemctl restart caddy
