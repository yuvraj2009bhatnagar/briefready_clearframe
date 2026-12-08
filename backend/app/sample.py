SAMPLE_REQUEST = (
    "Build a modern website for my bakery. "
    "Keep it simple and finish quickly."
)

SAMPLE_BRIEF = {
    "overview": "A bakery website with a simple design, but the details are still open.",
    "confirmed": [
        {
            "id": "c1",
            "text": "Website for a bakery",
            "quote": "Build a modern website for my bakery",
        },
        {
            "id": "c2",
            "text": "Simple design requested",
            "quote": "Keep it simple",
        },
    ],
    "unclear": [
        {
            "id": "u1",
            "text": "Design style described only as modern",
            "quote": "modern",
        },
        {
            "id": "u2",
            "text": "Timeline described only as quickly",
            "quote": "quickly",
        },
    ],
    "missing": [
        {"id": "m1", "text": "Number of pages"},
        {"id": "m2", "text": "Online ordering requirement"},
        {"id": "m3", "text": "Who supplies photos and written content"},
    ],
    "deliverables": [
        {"id": "d1", "text": "Bakery website", "done": False},
        {"id": "d2", "text": "Simple visual design", "done": False},
    ],
    "questions": [
        {
            "id": "q1",
            "text": "What does modern mean to you? Can you share a site you like?",
            "about": "u1",
        },
        {
            "id": "q2",
            "text": "What date do you need the website finished by?",
            "about": "u2",
        },
        {"id": "q3", "text": "How many pages do you need?", "about": "m1"},
        {
            "id": "q4",
            "text": "Do you need online ordering or only a showcase site?",
            "about": "m2",
        },
        {
            "id": "q5",
            "text": "Who will supply the photos and written content?",
            "about": "m3",
        },
    ],
}
