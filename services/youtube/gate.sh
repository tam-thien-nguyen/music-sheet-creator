#!/bin/sh
# Closes the way to everything at home, then keeps this network open for the container that shares it.
# That container shares the network but has no right to change these rules, and it starts only after them.
# They cannot be in the firewall of the NAS, because DSM throws away what others write there.
set -eu

# One place that stays open, such as 10.89.0.2:8789. The tunnel of the AI needs it, the YouTube part has none.
if [ -n "${OPEN:-}" ]; then
  iptables-legacy -A OUTPUT -p tcp -d "${OPEN%:*}" --dport "${OPEN#*:}" -j ACCEPT
fi
# Every private address, those of the NAS included, and everything that is sent to many devices at once.
for home in 10.0.0.0/8 100.64.0.0/10 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 224.0.0.0/3; do
  iptables-legacy -A OUTPUT -d "$home" -j DROP
done
touch /run/closed
echo "Đã chặn đường vào mạng trong nhà"
exec sleep infinity
