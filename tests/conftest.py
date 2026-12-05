"""Shared fixtures."""

import pytest


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations: None) -> None:
    """Load custom_components/ in every test."""


@pytest.fixture(autouse=True)
def no_shipped(request: pytest.FixtureRequest, tmp_path_factory: pytest.TempPathFactory):
    """Tests start with nothing shipped, unless marked `shipped` to read the real folder."""
    if request.node.get_closest_marker("shipped"):
        yield
        return
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(
            "custom_components.tangram_studio.registry.SHIPPED_FOLDER",
            tmp_path_factory.mktemp("shipped"),
        )
        yield
