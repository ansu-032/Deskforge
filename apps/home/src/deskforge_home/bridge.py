"""Desktop bridge for Deskforge Home."""

from __future__ import annotations

from deskforge_core.window import CoreBridge


class HomeBridge(CoreBridge):
    """Bridge methods specific to the Deskforge Home launcher."""

    def __init__(self) -> None:
        super().__init__(app_id="home")

    def list_templates(self) -> list[dict[str, str]]:
        """Return offline starter templates launchable from Deskforge Home."""
        return [
            {
                "id": "blank",
                "app_id": "writer",
                "name": "Blank Document",
                "description": "Clean page with standard margins.",
            },
            {
                "id": "resume",
                "app_id": "writer",
                "name": "Clean Resume",
                "description": "Structured CV layout with summary, experience, and skills.",
            },
            {
                "id": "report",
                "app_id": "writer",
                "name": "Project Report",
                "description": "Executive summary, findings table, and next steps.",
            },
            {
                "id": "letter",
                "app_id": "writer",
                "name": "Formal Letter",
                "description": "Sender header, date, salutation, and sign-off.",
            },
            {
                "id": "budget",
                "app_id": "sheets",
                "name": "Monthly Budget",
                "description": "Income, categories, and live SUM totals.",
            },
            {
                "id": "tracker",
                "app_id": "sheets",
                "name": "Expense Tracker",
                "description": "Dated expense log formatted in currency.",
            },
            {
                "id": "pitch",
                "app_id": "slides",
                "name": "Pitch Deck",
                "description": "4-slide deck covering overview, problem, traction, and roadmap.",
            },
            {
                "id": "status",
                "app_id": "slides",
                "name": "Project Update",
                "description": "Weekly team status slides with milestones and blockers.",
            },
        ]
