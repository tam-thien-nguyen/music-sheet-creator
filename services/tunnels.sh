#!/bin/sh
# For the owner, once: `yarn tunnels example.com`. Makes the two tunnels at Cloudflare and gives them names under the
# domain. Writes their tokens into .env, and what the Worker needs online into .env.online. Shows no token.
set -eu
umask 077
cd "$(dirname "$0")/.."

fail() {
  echo "$1" >&2
  exit 1
}

value_of() { sed -n "s/^$1=//p" .env | tail -1; }

# write FILE NAME VALUE: changes the line, or adds it.
write() {
  touch "$1"
  grep -v "^$2=" "$1" > "$1.new" || true
  echo "$2=$3" >> "$1.new"
  mv "$1.new" "$1"
}

domain=${1:-}
[ -n "$domain" ] || fail "Thiếu tên miền. Ví dụ: yarn tunnels example.com"
# The free certificate of Cloudflare covers one level below the domain, so the tunnels cannot stand below app.example.com.
if command -v dig > /dev/null && [ -z "$(dig +short NS "$domain")" ]; then
  fail "$domain không phải tên miền gốc. Chỉ ghi phần gốc, ví dụ example.com chứ không ghi app.example.com."
fi
[ -f .env ] || fail "Chưa có file .env. Làm theo .env.example."
[ "$(value_of APP_PASSWORD | wc -m)" -gt 12 ] || fail "Điền mật khẩu của trang vào dòng APP_PASSWORD trong .env, ít nhất 12 ký tự, rồi chạy lại."
for name in YOUTUBE_KEY TRANSCRIBER_KEY; do
  [ "$(value_of $name | wc -m)" -gt 32 ] || fail "Dòng $name trong .env còn trống hoặc ngắn quá."
done

# The certificate of the login opens the whole domain, so it is thrown away at the end.
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
chmod 777 "$folder"
cloudflared() {
  docker run --rm -v "$folder:/home/nonroot/.cloudflared" cloudflare/cloudflared:2026.12.2 "$@"
}

echo "Mở link dưới đây, chọn $domain, rồi bấm Authorize."
cloudflared tunnel login

for part in YOUTUBE TRANSCRIBER; do
  name=sheet-$(echo $part | tr '[:upper:]' '[:lower:]')
  token=$(cloudflared tunnel token "$name" 2> /dev/null) || {
    cloudflared tunnel create "$name" > /dev/null
    token=$(cloudflared tunnel token "$name")
  }
  cloudflared tunnel route dns "$name" "$name.$domain"
  write .env "${part}_TUNNEL" "$token"
  write .env.online "${part}_URL" "https://$name.$domain"
  write .env.online "${part}_KEY" "$(value_of ${part}_KEY)"
done
write .env COMPOSE_PROFILES online
write .env.online APP_PASSWORD "$(value_of APP_PASSWORD)"
echo "Xong. Hai đường hầm: sheet-youtube.$domain và sheet-transcriber.$domain"
