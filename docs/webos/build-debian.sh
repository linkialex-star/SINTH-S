#!/usr/bin/env bash
set -euo pipefail

ROOT="docs/webos"
WORK="${RUNNER_TEMP:-/tmp}/sinth-debian"
FS="$WORK/rootfs"
mkdir -p "$FS" "$ROOT/payload"
rm -rf "$FS"/*

sudo apt-get update
sudo apt-get install -y debootstrap cpio gzip xz-utils

sudo debootstrap --arch=i386 --foreign --variant=minbase \
  --include=apt,bash,ca-certificates,sudo,iproute2,iputils-ping,isc-dhcp-client,procps,psmisc,htop,less,nano,curl,wget,net-tools,bind9-dnsutils,file,findutils,grep,sed,gawk,coreutils,util-linux,kmod,lsof,strace,git,vim-tiny \
  bookworm "$FS" https://deb.debian.org/debian

sudo chroot "$FS" /debootstrap/debootstrap --second-stage

sudo chroot "$FS" /bin/bash -c '
set -e
echo sinth > /etc/hostname
cat > /etc/hosts <<EOF
127.0.0.1 localhost
127.0.1.1 sinth
EOF
cat > /etc/apt/sources.list <<EOF
deb https://deb.debian.org/debian bookworm main contrib non-free non-free-firmware
deb https://deb.debian.org/debian bookworm-updates main contrib non-free non-free-firmware
deb https://security.debian.org/debian-security bookworm-security main contrib non-free non-free-firmware
EOF
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends bash-completion
useradd -m -u 1000 -s /bin/bash xcape || true
echo "xcape ALL=(ALL:ALL) NOPASSWD: ALL" > /etc/sudoers.d/xcape
chmod 0440 /etc/sudoers.d/xcape
echo "root:sinth" | chpasswd
echo "xcape:sinth" | chpasswd
mkdir -p /home/xcape/.config
chown -R xcape:xcape /home/xcape
cat > /etc/profile.d/sinth.sh <<EOF
export LANG=C.UTF-8
export TERM=xterm-256color
export EDITOR=nano
export HISTFILE=/home/xcape/.bash_history
export PS1="\\u@\\h:\\w\\$ "
EOF
apt-get clean
rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/*.deb /var/cache/man/* /var/log/* /usr/share/doc/* /usr/share/man/* /usr/share/locale/* /usr/share/i18n/* /usr/share/info/*
'

sudo tee "$FS/init" >/dev/null <<'INIT'
#!/bin/bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
mount -t devtmpfs devtmpfs /dev 2>/dev/null || true
mkdir -p /dev/pts /dev/shm /run /proc /sys
[ -e /dev/console ] || mknod -m 600 /dev/console c 5 1
[ -e /dev/ttyS0 ] || mknod -m 600 /dev/ttyS0 c 4 64
mount -t proc proc /proc 2>/dev/null || true
mount -t sysfs sysfs /sys 2>/dev/null || true
mount -t devpts devpts /dev/pts 2>/dev/null || true
mount -t tmpfs tmpfs /run 2>/dev/null || true
hostname sinth
ip link set lo up 2>/dev/null || true
ip link set eth0 up 2>/dev/null || true
if command -v dhclient >/dev/null 2>&1; then
  timeout 8 dhclient -1 eth0 >/dev/null 2>&1 || true
fi
echo
echo "Debian GNU/Linux 12 (bookworm) — Sinth WebOS"
echo "Kernel Linux real · ambiente Debian i386 · usuário xcape"
echo "SINTH-OS-BOOT-OK"
exec setsid -c /bin/su - xcape </dev/ttyS0 >/dev/ttyS0 2>&1
INIT
sudo chmod 0755 "$FS/init"

# initramfs cpio newc, preserving device nodes and permissions.
sudo bash -c "cd '$FS' && find . -print0 | cpio --null -o --format=newc --owner=0:0 2>/dev/null | gzip -6 > '$WORK/initramfs.cpio.gz'"
sudo chown "$(id -u):$(id -g)" "$WORK/initramfs.cpio.gz"

# GitHub Pages and the browser loader use base64 text chunks of 1.5 MB.
base64 -w0 "$WORK/initramfs.cpio.gz" > "$WORK/initramfs.b64"
python3 - "$WORK/initramfs.b64" "$ROOT/payload" <<'PY'
import hashlib, json, pathlib, sys
src = pathlib.Path(sys.argv[1]).read_bytes()
out = pathlib.Path(sys.argv[2])
chunk_size = 1_500_000
names = []
for i in range(0, len(src), chunk_size):
    name = f"debian-initramfs-{i//chunk_size:02d}.txt"
    (out / name).write_bytes(src[i:i+chunk_size])
    names.append(name)
for p in out.glob("initramfs-*.txt"):
    p.unlink()
manifest_path = out / "manifest.json"
manifest = json.loads(manifest_path.read_text())
manifest["initramfs"] = {
    "size": len(__import__("base64").b64decode(src)),
    "sha256": hashlib.sha256(__import__("base64").b64decode(src)).hexdigest(),
    "chunks": names
}
manifest["distribution"] = "Debian GNU/Linux 12 (bookworm)"
manifest["architecture"] = "i386"
manifest["rootfs"] = "debootstrap minbase + apt/dpkg"
manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
PY

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git stash push -u -m "generated Debian payload"
git pull --rebase origin main
git stash pop
git add "$ROOT/payload"
git commit -m "Build Debian 12 minimal root filesystem for Sinth WebOS"
git push
