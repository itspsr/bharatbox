#!/bin/bash
bb_check() {
    docker compose version >/dev/null
    docker info >/dev/null
}
bb_compose() {
    BB_PORT="$port" BB_DOMAIN="$domain" BB_DATA="$data_dir" docker compose \
        --project-name "ynh-$app" -f "/etc/$app/compose.yaml" "$@"
}
bb_install() {
    bb_check
    install -d -m 700 "/etc/$app"
    install -m 600 ../conf/compose.yaml "/etc/$app/compose.yaml"
    bb_compose up -d --wait --wait-timeout 240
}
