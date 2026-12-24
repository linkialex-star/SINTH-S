#!/usr/bin/env bash
set -euo pipefail
ROOT="docs/webos"
WORK="${RUNNER_TEMP:-/tmp}/sinth-debian13-amd64"
FS="$WORK/rootfs"
OUT="$ROOT/payload"
mkdir -p "$FS" "$OUT"
sudo apt-get update
sudo apt-get install -y debootstrap cpio gzip xz-utils zstd
sudo debootstrap --arch=amd64 --foreign --variant=minbase --include=apt,bash,ca-certificates,sudo,adduser,iproute2,iputils-ping,isc-dhcp-client,procps,less,nano,curl,wget,findutils,grep,sed,gawk,coreutils,util-linux,kmod,tar,xz-utils trixie "$FS" https://deb.debian.org/debian
sudo chroot "$FS" /debootstrap/debootstrap --second-stage
sudo chroot "$FS" /bin/bash -c '
set -e
export DEBIAN_FRONTEND=noninteractive
echo sinth > /etc/hostname
cat > /etc/hosts <<EOF
127.0.0.1 localhost
127.0.1.1 sinth
EOF
cat > /etc/apt/sources.list <<EOF
deb https://deb.debian.org/debian trixie main contrib non-free non-free-firmware
deb https://deb.debian.org/debian trixie-updates main contrib non-free non-free-firmware
deb https://security.debian.org/debian-security trixie-security main contrib non-free non-free-firmware
EOF
apt-get update
apt-get install -y --no-install-recommends linux-image-amd64 sudo adduser iproute2 isc-dhcp-client ca-certificates curl wget nano less procps findutils grep sed gawk coreutils util-linux kmod tar xz-utils
adduser --uid 1000 --disabled-password --gecos "" xcape || true
echo "xcape ALL=(ALL:ALL) NOPASSWD: ALL" > /etc/sudoers.d/xcape
chmod 0440 /etc/sudoers.d/xcape
mkdir -p /home/xcape/.config
chown -R xcape:xcape /home/xcape
cat > /etc/profile.d/sinth.sh <<EOF
export LANG=C.UTF-8
export TERM=xterm-256color
export EDITOR=nano
export HISTFILE=/home/xcape/.bash_history
export PS1="\\u@\\h:\\w\\$ "
help() { /usr/local/bin/sinth-help "\$@"; }
man() { /usr/local/bin/sinth-help "\$@"; }
EOF
apt-get clean
rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/*.deb /var/cache/man/* /var/log/* /usr/share/doc/* /usr/share/man/* /usr/share/locale/* /usr/share/i18n/* /usr/share/info/*
# Peso morto para um guest emulado: hwdb do udev (23 MB, udev nem roda
# no init), magic do file (10 MB), vim e bash-completion (editor e nano).
rm -rf /usr/lib/udev/hwdb.bin /usr/lib/udev/hwdb.d /usr/lib/file/magic.mgc \
  /usr/share/vim /usr/share/bash-completion /etc/bash_completion.d \
  /var/cache/debconf/*-old /usr/share/lintian /usr/share/bug
'
KERNEL="$(sudo find "$FS/boot" -maxdepth 1 -type f -name 'vmlinuz-*' | sort -V | tail -1)"
test -n "$KERNEL"
KVER="${KERNEL##*/vmlinuz-}"
# O debootstrap instala um kernel e o apt upgrade traz outro: o antigo
# ficava inteiro dentro do initramfs (~100 MB de modulos + vmlinuz).
# Purga todo linux-image que nao seja o atual.
for old in $(sudo ls "$FS/lib/modules" 2>/dev/null); do
  if [ "$old" != "$KVER" ]; then
    echo "Purging old kernel $old (keeping $KVER)"
    sudo chroot "$FS" apt-get purge -y "linux-image-$old" || true
    sudo rm -rf "$FS/lib/modules/$old" "$FS/boot/vmlinuz-$old" \
      "$FS/boot/config-$old" "$FS/boot/System.map-$old"
  fi
done
cp "$KERNEL" "$WORK/vmlinuz-amd64"
# O kernel boota de fora (bzimage do v86): boot/ dentro do rootfs e
# peso morto de download e de unpack (24,9 MB com os dois kernels).
sudo rm -rf "$FS/boot"
sudo mkdir -p "$FS/boot"
# manual/help dentro da imagem: antes a pagina injetava os dois pela
# serial em ~50 capturas logo apos o boot, monopolizando o terminal
# e colidindo com o que o usuario digitava (sudo parecia travado).
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
sudo mkdir -p "$FS/usr/share/sinth" "$FS/usr/local/bin"
sudo cp "$SCRIPT_DIR/manual.txt" "$FS/usr/share/sinth/manual.txt"
sudo cp "$SCRIPT_DIR/sinth-help.sh" "$FS/usr/local/bin/sinth-help"
sudo chmod 755 "$FS/usr/local/bin/sinth-help"
# systemd/udev/initramfs-tools: o init e bash proprio, nada sobe
# systemd nem udev no guest (~37 MB). libsystemd0 fica (dependencia).
sudo rm -rf "$FS/usr/lib/systemd" "$FS/usr/lib/x86_64-linux-gnu/systemd" \
  "$FS/usr/lib/udev" "$FS/etc/systemd" "$FS/usr/share/initramfs-tools" \
  "$FS/etc/initramfs-tools" "$FS/var/cache/debconf" \
  "$FS/var/lib/dpkg/status-old" "$FS/var/lib/dpkg/available"
sudo mkdir -p "$FS/var/cache/debconf"
# trava de regressao: uma so arvore de modulos, a do kernel atual
test "$(sudo ls "$FS/lib/modules" | wc -l)" -eq 1
# The v86_64 virtual NIC is NE2000. Keep only its driver modules, not the
# hundreds of unrelated Linux modules shipped in the generic Debian kernel.
MODROOT="$FS/lib/modules/$KVER"
KEEP="$WORK/keep-modules"
sudo rm -rf "$KEEP"
sudo mkdir -p "$KEEP"
FOUND=0
while IFS= read -r mod; do
  [ -n "$mod" ] || continue
  rel="${mod#"$MODROOT"/}"
  sudo mkdir -p "$KEEP/$(dirname "$rel")"
  sudo cp -a "$mod" "$KEEP/$rel"
  FOUND=$((FOUND + 1))
done < <(sudo find "$MODROOT" -type f \( -name 'ne2k-pci.ko*' -o -name '8390.ko*' \))
if [ "$FOUND" -ge 2 ]; then
  for meta in modules.builtin modules.builtin.modinfo modules.order; do
    [ ! -f "$MODROOT/$meta" ] || sudo cp -a "$MODROOT/$meta" "$KEEP/"
  done
  sudo rm -rf "$MODROOT"
  sudo mkdir -p "$MODROOT"
  sudo cp -a "$KEEP/." "$MODROOT/"
  sudo chroot "$FS" depmod -a "$KVER"
  echo "Kept only NE2000 driver modules and dependencies ($FOUND files)."
else
  echo "WARNING: NE2000 modules were not both found; keeping full module tree."
fi
sudo rm -rf "$KEEP"
# The custom v86 initramfs is the boot image; Debian's nested initramfs is redundant.
sudo rm -f "$FS"/boot/initrd.img-* "$FS/initrd.img"
echo "Rootfs size by top-level directory before packing:"
sudo du -x -h -d 1 "$FS" | sort -h | tail -20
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
# cpio empacota tudo como root: devolver a casa ao xcape
chown -R xcape:xcape /home/xcape 2>/dev/null || true
chmod 755 /home/xcape 2>/dev/null || true
ip link set lo up 2>/dev/null || true
modprobe 8390 2>/dev/null || true
modprobe ne2k-pci 2>/dev/null || true
ip link set eth0 up 2>/dev/null || true
(timeout 20 dhclient -1 eth0 >/dev/null 2>&1 &)
# rede sobe em segundo plano: nao segurar o prompt por DHCP
echo
echo "Debian GNU/Linux 13 (trixie) — Sinth WebOS"
echo "Kernel Linux amd64 · usuário xcape"
echo "SINTH-OS-BOOT-OK"
exec setsid -c /bin/su - xcape </dev/ttyS0 >/dev/ttyS0 2>&1
INIT
sudo chmod 0755 "$FS/init"
sudo mkdir -p "$FS/dev" "$FS/proc" "$FS/sys" "$FS/run" "$FS/tmp"
sudo chmod 1777 "$FS/tmp"
sudo bash -c "cd '$FS' && find . -print0 | cpio --null -o --format=newc --owner=0:0 2>/dev/null | zstd -19 -T0 -q > '$WORK/debian13-amd64-initramfs.cpio.zst'"
base64 -w0 "$WORK/vmlinuz-amd64" > "$WORK/kernel.b64"
base64 -w0 "$WORK/debian13-amd64-initramfs.cpio.zst" > "$WORK/initramfs.b64"
python3 - "$WORK/kernel.b64" "$WORK/initramfs.b64" "$OUT" "$KVER" <<'PY'
import base64, hashlib, json, pathlib, sys
kernel_b64, initrd_b64, out_dir, kver = sys.argv[1:]
out = pathlib.Path(out_dir)
def split(src_path, prefix):
    raw = base64.b64decode(pathlib.Path(src_path).read_bytes())
    names = []
    size = 1_500_000
    for i in range(0, len(raw), size):
        name = f"{prefix}-{i//size:03d}.txt"
        (out / name).write_text(base64.b64encode(raw[i:i+size]).decode())
        names.append(name)
    return {"size": len(raw), "chunk_size": size, "sha256": hashlib.sha256(raw).hexdigest(), "chunks": names}
for pattern in ("kernel-*.txt", "debian-initramfs-*.txt"):
    for p in out.glob(pattern): p.unlink()
manifest = {
  "distribution": "Debian GNU/Linux 13 (trixie)",
  "architecture": "amd64",
  "kernel_version": kver,
  "rootfs": "debootstrap minbase + apt/dpkg",
  "kernel": split(kernel_b64, "kernel"),
  "initramfs": split(initrd_b64, "debian-initramfs")
}
(out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
print(json.dumps({k: (v if not isinstance(v,dict) else {"size":v["size"],"chunks":len(v["chunks"])}) for k,v in manifest.items()}, indent=2))
PY
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git stash push -u -m "generated Debian 13 amd64 payload"
git pull --rebase origin main
git stash pop
git add "$OUT"
git commit -m "Build Debian 13 Trixie amd64 Linux environment"
git push
