import socket
import tempfile
import unittest

from network import gateway, is_reachable, reachable


class Network(unittest.TestCase):
    def test_a_program_that_answers_is_reachable(self):
        with socket.create_server(("127.0.0.1", 0)) as server:
            port = server.getsockname()[1]
            self.assertEqual(reachable(["127.0.0.1"], [port]), [f"127.0.0.1:{port}"])

    def test_a_refusal_is_an_answer_too(self):
        with socket.create_server(("127.0.0.1", 0)) as server:
            port = server.getsockname()[1]
        self.assertTrue(is_reachable("127.0.0.1", port))

    def test_silence_is_what_a_firewall_gives(self):
        # This range is kept for documentation, so nobody answers there.
        self.assertEqual(reachable(["192.0.2.1"], [80, 443], seconds=0.3), [])

    def test_the_gateway_is_read_from_the_routes(self):
        with tempfile.NamedTemporaryFile("w") as routes:
            routes.write("Iface\tDestination\tGateway\neth0\t004D1EAC\t00000000\neth0\t00000000\t014D1EAC\n")
            routes.flush()
            self.assertEqual(gateway(routes.name), "172.30.77.1")


if __name__ == "__main__":
    unittest.main()
