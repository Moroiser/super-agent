import unittest
from unittest.mock import Mock, patch

import owner_login
from render import render


class OwnerConsoleTest(unittest.TestCase):
    def test_native_exchange_sets_a_host_only_secure_cookie(self):
        upstream = Mock(status=303)
        upstream.getheader.return_value = "dsh-auth-fixture=v2.payload.mac; Path=/; Max-Age=240"
        conn = Mock()
        conn.getresponse.return_value = upstream
        with patch.object(owner_login, "launch_token", return_value="test-token"), patch.object(
            owner_login, "HTTPConnection", return_value=conn
        ):
            result = owner_login.exchange("agent.example.org")
        conn.request.assert_called_once_with(
            "GET", "/?token=test-token", headers={"Host": "agent.example.org"}
        )
        conn.close.assert_called_once()
        self.assertIn("Secure", result)
        self.assertIn("HttpOnly", result)
        self.assertIn("SameSite=Strict", result)
        self.assertNotIn("test-token", result)

    def test_rejects_missing_or_non_native_session_cookie(self):
        for code, cookie in [
            (401, ""),
            (303, "foreign=fixture; Path=/"),
            (303, "dsh-auth-fixture=v2.payload.mac; Path=/; Domain=example.org"),
        ]:
            with self.subTest(code=code, cookie=cookie):
                upstream = Mock(status=code)
                upstream.getheader.return_value = cookie
                with patch.object(owner_login, "launch_token", return_value="test-token"), patch.object(
                    owner_login, "HTTPConnection"
                ) as connection:
                    connection.return_value.getresponse.return_value = upstream
                    with self.assertRaises(ValueError):
                        owner_login.exchange("agent.example.org")

    def test_render_keeps_all_routes_behind_one_gate(self):
        files = render("agent.example.org", "agent", "www-data", 1001, "/usr/bin/dsh",
                       "web", "/etc/ssl/cert", "/etc/ssl/key", "/etc/agent/owners")
        nginx = files["dsh-owner.nginx.conf"]
        self.assertIn('auth_basic "Agent Owner";', nginx)
        self.assertEqual(nginx.count("auth_basic "), 1)
        self.assertIn('proxy_set_header Authorization "";', nginx)
        self.assertIn("proxy_set_header Upgrade $http_upgrade;", nginx)
        self.assertIn("access_log off;", nginx)
        self.assertIn("--host 127.0.0.1", files["dsh.service"])
        self.assertIn("--trusted-host agent.example.org", files["dsh.conf"])
        self.assertIn("SocketMode=0660", files["super-agent-dsh-owner.socket"])
        self.assertIn("User=agent", files["super-agent-dsh-owner.service"])
