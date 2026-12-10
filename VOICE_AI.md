# Voice AI Feature — Documentation

> **Status:** Temporarily removed from the active BriefReady website and codebase for now. This document preserves the purpose, design, and value of the Voice AI feature for future reference or re-integration.

---

## Purpose

BriefReady turns a vague client message into a structured project brief with **Confirmed Requirements**, **Unclear / To Be Confirmed**, and **Missing Decisions**. Even after the initial breakdown, most real-world client requests still leave gaps (such as exact deadlines, page counts, budget ranges, content ownership, or design preferences).

The **Voice AI** feature was built to bridge that gap conversationally: instead of forcing a freelancer or client to manually edit every card or type out a long follow-up email, Voice AI conducted a natural, spoken back-and-forth conversation to clarify open items and fill in the missing parts of the brief in real time.

---

## Why It Was Used

1. **Faster Clarification Through Natural Speech**
   Talking through open questions is much faster and more natural than filling out forms. A user could speak freely—even answering several open items in a single sentence—and let the AI organize those details into the right brief sections.

2. **Quote-Verified Grounding (No Hallucinations)**
   Every change proposed or applied by Voice AI had to be backed by an exact quote from the speaker's own words or the original request. If a spoken answer was still vague (e.g., *"make it look modern"*), it stayed in **Unclear** rather than being falsely marked **Confirmed**.

3. **Safe, Reversible Brief Updates**
   Voice AI supported live auto-fill as well as manual review, with one-click **Undo** so users stayed in full control of their brief without risking accidental overwrites.

4. **Privacy-First Voice Processing**
   Audio was converted to 16 kHz mono WAV in the browser, processed transiently in memory (via **Gnani AI** Prisma v3.0 STT and Timbre v3.0 TTS, with a browser Web Speech API fallback), and never written to disk or stored as a saved history.

---

## How Helpful It Was

- **Closed scope gaps before work began:** Turned "I'll figure it out later" missing decisions into concrete, confirmed requirements.
- **Reduced back-and-forth with clients:** Helped freelancers walk through open questions in minutes—either live with a client or while reviewing notes—before sending a final scope and quote.
- **Kept the brief consistent:** Automatically moved resolved items to **Confirmed Requirements**, updated **Deliverables**, and removed answered questions from **Questions for the Client**.
- **Accessible everywhere:** Worked with microphone voice input as well as a typed fallback when a microphone or speech service wasn't available.
