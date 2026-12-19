#!/usr/bin/env python3
"""Cloudflare DNS management script for sg.followaigc.com.

Creates or updates the A record for sg.followaigc.com pointing to the origin server.
"""
import json
import os
import sys
import urllib.request
import urllib.error

ZONE_NAME = "followaigc.com"
RECORD_NAME = "sg.followaigc.com"
ORIGIN_IP = os.environ.get("CF_ORIGIN_IP", "").strip()
API_BASE = "https://api.cloudflare.com/client/v4"


def get_token() -> str:
    env_tok = os.environ.get("CF_API_TOKEN", "").strip()
    if env_tok:
        return env_tok
    raise RuntimeError("Please set CF_API_TOKEN environment variable")


def cf_request(token: str, method: str, path: str, payload: dict | None = None) -> tuple[int, dict]:
    req = urllib.request.Request(
        API_BASE + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        body = json.loads(exc.read().decode() or "{}")
        return exc.code, body


def main():
    if not ORIGIN_IP:
        raise RuntimeError("Please set CF_ORIGIN_IP environment variable")
    token = get_token()
    print("Obtained Cloudflare API token.")

    # 1. Lookup Zone
    status, body = cf_request(token, "GET", f"/zones?name={ZONE_NAME}")
    if status != 200 or not body.get("result"):
        print(f"Failed to find zone {ZONE_NAME}: {body}")
        sys.exit(1)

    zone_info = body["result"][0]
    zone_id = zone_info["id"]
    print(f"Zone: {ZONE_NAME} (ID: {zone_id})")

    # 2. Check existing records for RECORD_NAME
    status, body = cf_request(token, "GET", f"/zones/{zone_id}/dns_records?name={RECORD_NAME}")
    if status != 200:
        print(f"Failed to lookup DNS record: {body}")
        sys.exit(1)

    records = body.get("result", [])
    if records:
        rec = records[0]
        rec_id = rec["id"]
        print(f"Record {RECORD_NAME} already exists: ID={rec_id}, Type={rec['type']}, Content={rec['content']}, Proxied={rec['proxied']}")
        if rec["content"] != ORIGIN_IP or not rec["proxied"]:
            print(f"Updating record {rec_id} to {ORIGIN_IP} (proxied=True)...")
            update_payload = {
                "type": "A",
                "name": RECORD_NAME,
                "content": ORIGIN_IP,
                "ttl": 1,
                "proxied": True,
            }
            u_status, u_body = cf_request(token, "PUT", f"/zones/{zone_id}/dns_records/{rec_id}", update_payload)
            if u_status not in (200, 201):
                print(f"Update failed: {u_body}")
                sys.exit(1)
            print("Record updated successfully.")
        else:
            print("Record is already up-to-date.")
    else:
        # 3. Create Record
        print(f"Creating A record for {RECORD_NAME} -> {ORIGIN_IP} (proxied=True)...")
        create_payload = {
            "type": "A",
            "name": RECORD_NAME,
            "content": ORIGIN_IP,
            "ttl": 1,
            "proxied": True,
        }
        c_status, c_body = cf_request(token, "POST", f"/zones/{zone_id}/dns_records", create_payload)
        if c_status not in (200, 201):
            print(f"Failed to create record: {c_body}")
            sys.exit(1)
        res = c_body["result"]
        print(f"Record created successfully! ID={res['id']}, Name={res['name']}, Content={res['content']}, Proxied={res['proxied']}")


if __name__ == "__main__":
    main()
