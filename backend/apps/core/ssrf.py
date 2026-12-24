"""SSRF protection utilities for outbound webhooks, integrations, and AI endpoints."""
import ipaddress
import socket
from urllib.parse import urlparse


def validate_outbound_url(url: str) -> tuple[bool, str]:
    """Validate that an outbound URL uses http(s) and does not resolve to private/loopback/metadata IPs."""
    if not url or not isinstance(url, str):
        return False, "URL is required."
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https"):
        return False, "Only http and https URLs are allowed."
    hostname = parsed.hostname
    if not hostname:
        return False, "URL hostname is missing."
    if hostname.lower() in ("localhost", "metadata.google.internal"):
        return False, "Loopback and cloud metadata hostnames are blocked."

    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror:
        return False, f"Hostname '{hostname}' could not be resolved."

    for info in infos:
        ip_str = info[4][0]
        try:
            ip = ipaddress.ip_address(ip_str)
            if (
                ip.is_private
                or ip.is_loopback
                or ip.is_link_local
                or ip.is_multicast
                or ip.is_reserved
            ):
                return False, f"Blocked non-public IP destination ({ip_str})."
        except ValueError:
            return False, "Invalid resolved IP address."

    return True, "ok"
