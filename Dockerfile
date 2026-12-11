FROM node:24-bookworm-slim

ARG OPENSCAD_APPIMAGE=https://files.openscad.org/snapshots/OpenSCAD-2026.10.11-x86_64.AppImage

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git xvfb xauth libgl1 libegl1 libopengl0 libglu1-mesa libgl1-mesa-dri libharfbuzz0b libfontconfig1 fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/* \
 && curl -fsSL -o /tmp/openscad.AppImage "$OPENSCAD_APPIMAGE" \
 && chmod +x /tmp/openscad.AppImage \
 && cd /opt \
 && /tmp/openscad.AppImage --appimage-extract > /dev/null \
 && mv squashfs-root openscad \
 && ln -s /opt/openscad/AppRun /usr/local/bin/openscad \
 && rm /tmp/openscad.AppImage

RUN corepack enable

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile

ENV SCAD_WORKSPACE=/workspace
RUN mkdir -p /workspace \
 && printf 'server:\n  host: 0.0.0.0\n  open: false\n' > config.yaml \
 && xvfb-run -a pnpm scad doctor

VOLUME /workspace
EXPOSE 5180

CMD ["xvfb-run", "-a", "pnpm", "scad", "serve"]
