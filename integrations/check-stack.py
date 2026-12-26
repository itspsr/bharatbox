"""Use the runner's loopback listener in place of platform gateways."""
import os
import sys
from pathlib import Path
import yaml

platform, output = sys.argv[1:]
source = {
    "umbrel": "umbrel/itspsr-bharatbox/docker-compose.yml",
    "casaos": "casaos/Apps/BharatBox/docker-compose.yml",
    "yunohost": "yunohost/conf/compose.yaml",
}[platform]
spec = yaml.safe_load((Path(__file__).parent / source).read_text())
services = spec["services"]
if platform == "umbrel":
    proxy = services.pop("app_proxy")["environment"]
    assert proxy["APP_HOST"] == "itspsr-bharatbox_web_1"
    assert int(proxy["APP_PORT"]) == 8080
    services["web"]["ports"] = ["127.0.0.1:18480:8080"]
if platform == "yunohost":
    services["api"]["environment"]["PUBLIC_ORIGIN"] = os.environ["TEST_ORIGIN"]
Path(output).write_text(yaml.safe_dump(spec, sort_keys=False))

