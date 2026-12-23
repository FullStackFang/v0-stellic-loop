---------------------------- MODULE CardCharges ----------------------------
(* Pay only if it goes: when a saved card may be charged, on one outing.                                     *)
(* Each action is one database transaction, one database statement, or one call to Stripe, and names the     *)
(* function it stands for. Anything else may happen between two actions, as it may between two requests.      *)
(* `hold` is lib/booking/hold.ts, `booking` is lib/booking/booking.ts, `actions` is app/book/actions.ts.      *)
EXTENDS Naturals, FiniteSets, TLC

CONSTANTS
  TwoSheets,     \* those who may have two sheets open, so two cards
  Persons,       \* people other than the organizer, who holds a ticket and gives no card (design D6)
  Settlers,      \* runs of hold.settleUp that may overlap: a join's, an edit's, the sweep's
  Prices, Needs, \* the prices and numbers an outing may have
  Presses,       \* what the organizer does in this scenario: any of "edit", "calloff", "refund"
  \* Guards that are in the code today. A FALSE is a break the check must catch.
  KeyPerCard,         \* hold.settleUp: the charge's idempotency key is the outing, the person and the card
  SaveChecksLapsed,   \* hold.saveCard: `if (!f.card || lapsed(f, now)) return ...`
  SaveChecksTerms,    \* hold.saveCard: `got.metadata.cents !== ... || got.metadata.need !== ...`
  DueChecksWent,      \* hold.settleUp: `b.went_at is not null` in the read of the cards due
  \* Guards that are NOT in the code today: each closes one finding (SKILL.md, "Known findings").
  SaveRefusesSecondCard, \* hold.saveCard refuses a new card while the ticket holds one that is saved
  CancelLooksInside,     \* booking.cancelBooking refuses, inside its own transaction, while a charge is made or owed
  EditReleasesInside     \* booking.updateBooking hands old cards back, and checks went_at, inside its own transaction

VARIABLES
  went, lapsed, cancelled, \* booking.went_at, lapsed_at, cancelled_at: set or not
  price, need,             \* booking.price_cents, need
  ticket,                  \* booking_ticket, by person
  sheet,                   \* the checkout sessions people finished, by card: the terms in their metadata
  attached,                \* cards Stripe still keeps
  payments,                \* payments Stripe made, by card
  refused,                 \* cards whose charge Stripe refused: the key answers the same again
  refunded,                \* cards whose payment was given back
  unkept,                  \* cards saveCard turned away and has still to remove
  settler,                 \* where each run of settleUp stands
  cancelling, editing,     \* the organizer's two-step presses, between their steps
  wentWith                 \* history: how many were in when it went

vars == <<went, lapsed, cancelled, price, need, ticket, sheet, attached, payments, refused, refunded, unkept, settler, cancelling, editing, wentWith>>

Cards == (Persons \X {1}) \cup (TwoSheets \X {2})
AnyRun == Permutations(Settlers)   \* the runs are alike, so TLC checks one order of their names
NoCard == <<"none", 0>>
NoTicket == [held |-> FALSE, state |-> "none", card |-> NoCard, cents |-> 0, need |-> 0, pay |-> NoCard]
NoSheet == [cents |-> 0, need |-> 0, told |-> 0]
Idle == [at |-> "idle", todo |-> {}, now |-> NoCard, paid |-> FALSE]
NoEdit == [at |-> "none", price |-> 0, need |-> 0]

Init ==
  /\ went = FALSE /\ lapsed = FALSE /\ cancelled = FALSE
  /\ price = CHOOSE cents \in Prices : TRUE   \* prices are only compared with each other, so any one will do
  /\ need \in Needs
  /\ ticket = [p \in Persons |-> NoTicket]
  /\ sheet = [c \in Cards |-> NoSheet]
  /\ attached = {} /\ payments = [c \in Cards |-> 0] /\ refused = {} /\ refunded = {} /\ unkept = {}
  /\ settler = [s \in Settlers |-> Idle]
  /\ cancelling = FALSE /\ editing = NoEdit /\ wentWith = 0

----------------------------------------------------------------------------
(* settleUp's first statement: `update booking set lapsed_at ... where went_at is null and decide_at<=now`. *)
(* The time may pass at any moment, so this may happen at any moment.                                        *)
MarkLapsed == ~went /\ ~lapsed /\ ~cancelled /\ lapsed' = TRUE
  /\ UNCHANGED <<went, cancelled, price, need, ticket, sheet, attached, payments, refused, refunded, unkept, settler, cancelling, editing, wentWith>>

----------------------------------------------------------------------------
(* hold.startSave, and the person giving the card in Stripe's form. `cents` and `need` are the session's       *)
(* metadata. `told` is what the sheet says: "only if N are in", or, once it has gone, "Pay now" (0).          *)
StartSave(c) == LET t == ticket[c[1]] IN
  /\ sheet[c] = NoSheet /\ (c[2] = 2 => sheet[<<c[1], 1>>] # NoSheet)
  /\ ~cancelled /\ ~lapsed
  /\ ~(t.held /\ t.state \in {"saved", "paid"})
  /\ sheet' = [sheet EXCEPT ![c] = [cents |-> price, need |-> need, told |-> IF went THEN 0 ELSE need]]
  /\ attached' = attached \cup {c}
  /\ UNCHANGED <<went, lapsed, cancelled, price, need, ticket, payments, refused, refunded, unkept, settler, cancelling, editing, wentWith>>

(* hold.saveCard's transaction, under `for update` on the booking. `now` was read when the request began, so *)
(* a request may still go through after the time, until lapsed_at is written. The model allows that.        *)
TermsNow(c) == sheet[c].cents = price /\ sheet[c].need = need
SaveCard(c) == LET p == c[1] t == ticket[p] IN
  /\ sheet[c] # NoSheet /\ ~cancelled
  /\ ~(t.held /\ (t.state = "paid" \/ t.card = c))
  /\ IF \/ SaveChecksLapsed /\ lapsed
        \/ SaveChecksTerms /\ ~TermsNow(c)
        \/ SaveRefusesSecondCard /\ t.held /\ t.state = "saved"
     THEN unkept' = unkept \cup {c} /\ UNCHANGED <<ticket, went, wentWith>>
     ELSE LET after == [ticket EXCEPT ![p] = [held |-> TRUE, state |-> "saved", card |-> c, cents |-> price, need |-> need, pay |-> NoCard]]
              in == 1 + Cardinality({q \in Persons : after[q].held /\ after[q].state = "saved"})
          IN /\ ticket' = after /\ UNCHANGED unkept
             /\ IF ~went /\ in >= need THEN went' = TRUE /\ wentWith' = in ELSE UNCHANGED <<went, wentWith>>
  /\ UNCHANGED <<lapsed, cancelled, price, need, sheet, attached, payments, refused, refunded, settler, cancelling, editing>>
(* saveCard, after the transaction: `api.forget` of a card it turned away. *)
ForgetUnkept(c) == c \in unkept /\ unkept' = unkept \ {c} /\ attached' = attached \ {c}
  /\ UNCHANGED <<went, lapsed, cancelled, price, need, ticket, sheet, payments, refused, refunded, settler, cancelling, editing, wentWith>>

(* booking.leave: one transaction. *)
Leave(p) == ticket[p].held /\ ~went /\ ~cancelled /\ ticket' = [ticket EXCEPT ![p].held = FALSE]
  /\ UNCHANGED <<went, lapsed, cancelled, price, need, sheet, attached, payments, refused, refunded, unkept, settler, cancelling, editing, wentWith>>

----------------------------------------------------------------------------
(* hold.settleUp. It is called after every join, edit, step out and call-off, and by the sweep, so a run may *)
(* begin at any time. A run that stops part way is one that takes no further step.                           *)
SettleSame == UNCHANGED <<went, lapsed, cancelled, price, need, sheet, refunded, unkept, cancelling, editing, wentWith>>
Due == {p \in Persons : LET t == ticket[p] IN
  /\ DueChecksWent => went
  /\ ~cancelled
  /\ t.held /\ t.state = "saved" /\ t.card # NoCard /\ t.cents = price}
(* With no card due a run goes straight to ReadSpare: as a run may begin at any time, nothing is lost by it. *)
ReadDue(s) == settler[s].at = "idle" /\ Due # {}
  /\ settler' = [settler EXCEPT ![s] = [Idle EXCEPT !.at = "charge", !.todo = {ticket[p].card : p \in Due}]]
  /\ SettleSame /\ UNCHANGED <<ticket, attached, payments, refused>>
(* One `api.charge`: Stripe acts, then the answer comes back, or is lost. A key asked before answers as it did.   *)
(* A card that was removed cannot be charged afresh: Stripe answers with an error, which settleUp skips.     *)
Charge(s, c) == LET left == settler[s].todo \ {c}
                    heard(ok) == [settler EXCEPT ![s] = [at |-> "answer", todo |-> left, now |-> c, paid |-> ok]]
                    lost == [settler EXCEPT ![s].todo = left] IN
  /\ settler[s].at = "charge" /\ c \in settler[s].todo
  /\ \/ /\ KeyPerCard /\ payments[c] > 0 /\ settler' \in {heard(TRUE), lost} /\ UNCHANGED <<payments, refused>>
     \/ /\ KeyPerCard /\ c \in refused /\ settler' \in {heard(FALSE), lost} /\ UNCHANGED <<payments, refused>>
     \/ /\ (KeyPerCard => payments[c] = 0 /\ c \notin refused) /\ c \in attached /\ payments[c] < 2
        /\ \/ payments' = [payments EXCEPT ![c] = @ + 1] /\ settler' \in {heard(TRUE), lost} /\ UNCHANGED refused
           \/ refused' = refused \cup {c} /\ settler' \in {heard(FALSE), lost} /\ UNCHANGED payments
     \/ settler' = lost /\ UNCHANGED <<payments, refused>>
  /\ SettleSame /\ UNCHANGED <<ticket, attached>>
(* `update booking_ticket set card_state=... where person_id=$2 and card_state='saved'`: any saved card, not only this one. *)
WriteAnswer(s) == LET r == settler[s] p == r.now[1] IN
  /\ r.at = "answer"
  /\ ticket' = IF ticket[p].state # "saved" THEN ticket
               ELSE IF r.paid THEN [ticket EXCEPT ![p].state = "paid", ![p].pay = r.now] ELSE [ticket EXCEPT ![p].state = "failed"]
  /\ settler' = [settler EXCEPT ![s] = [Idle EXCEPT !.at = "charge", !.todo = r.todo]]
  /\ SettleSame /\ UNCHANGED <<attached, payments, refused>>
Spare == {p \in Persons : LET t == ticket[p] IN t.card # NoCard /\ (~t.held \/ t.state # "saved" \/ cancelled \/ lapsed)}
ReadSpare(s) == ((settler[s].at = "charge" /\ settler[s].todo = {}) \/ (settler[s].at = "idle" /\ Spare # {}))
  /\ settler' = [settler EXCEPT ![s] = IF Spare = {} THEN Idle ELSE [Idle EXCEPT !.at = "forget", !.todo = {ticket[p].card : p \in Spare}]]
  /\ SettleSame /\ UNCHANGED <<ticket, attached, payments, refused>>
Forget(s, c) == settler[s].at = "forget" /\ c \in settler[s].todo
  /\ attached' = attached \ {c}
  /\ settler' = [settler EXCEPT ![s] = [Idle EXCEPT !.at = "clear", !.todo = settler[s].todo \ {c}, !.now = c]]
  /\ SettleSame /\ UNCHANGED <<ticket, payments, refused>>
(* `update booking_ticket set stripe_card=null where ... and stripe_card=$3` *)
ClearCard(s) == LET r == settler[s] p == r.now[1] IN
  /\ r.at = "clear"
  /\ ticket' = IF ticket[p].card = r.now THEN [ticket EXCEPT ![p].card = NoCard] ELSE ticket
  /\ settler' = [settler EXCEPT ![s] = IF r.todo = {} THEN Idle ELSE [Idle EXCEPT !.at = "forget", !.todo = r.todo]]
  /\ SettleSame /\ UNCHANGED <<attached, payments, refused>>

----------------------------------------------------------------------------
(* actions.updateBookingAction: hold.beforeChange, booking.updateBooking, then hold.afterChange's release, each  *)
(* on its own. One edit in a run.                                                                            *)
OldTerms(t, cents, n) == t.held /\ t.state = "saved" /\ (t.cents # cents \/ t.need # n)
Release(cents, n) == [p \in Persons |-> IF ~went /\ OldTerms(ticket[p], cents, n) THEN [ticket[p] EXCEPT !.held = FALSE] ELSE ticket[p]]
EditSame == UNCHANGED <<went, lapsed, cancelled, sheet, attached, payments, refused, refunded, unkept, settler, cancelling, wentWith>>
CheckEdit(cents, n) == "edit" \in Presses /\ editing.at = "none" /\ ~cancelled /\ (cents # price \/ n # need) /\ ~(went /\ cents # price)
  /\ editing' = [at |-> "checked", price |-> cents, need |-> n]
  /\ EditSame /\ UNCHANGED <<price, need, ticket>>
WriteEdit ==
  /\ editing.at = "checked" /\ ~cancelled
  /\ EditReleasesInside => ~(went /\ editing.price # price)
  /\ price' = editing.price /\ need' = editing.need /\ editing' = [editing EXCEPT !.at = "written"]
  /\ ticket' = IF EditReleasesInside THEN Release(editing.price, editing.need) ELSE ticket
  /\ EditSame
ReleaseOld == editing.at = "written" /\ editing' = [editing EXCEPT !.at = "done"]
  /\ ticket' = Release(price, need)
  /\ EditSame /\ UNCHANGED <<price, need>>

(* actions.cancelBookingAction: hold.beforeCancel, then booking.cancelBooking, each on its own. *)
CancelSame == UNCHANGED <<went, lapsed, price, need, ticket, sheet, attached, payments, refused, refunded, unkept, settler, editing, wentWith>>
CheckCancel == "calloff" \in Presses /\ ~cancelling /\ ~cancelled /\ (\A p \in Persons : ticket[p].state # "paid") /\ cancelling' = TRUE
  /\ CancelSame /\ UNCHANGED cancelled
WriteCancel ==
  /\ cancelling /\ ~cancelled
  /\ CancelLooksInside => \A p \in Persons : ticket[p].state # "paid" /\ ~(went /\ ticket[p].held /\ ticket[p].state = "saved")
  /\ cancelled' = TRUE /\ cancelling' = FALSE
  /\ CancelSame

(* hold.refundTicket: Stripe gives the ticket's own payment back, then hold.bookRefunded writes it, there or from *)
(* the webhook. An outing called off is "gone", so its payments cannot be refunded from Loopd.                *)
RefundSame == UNCHANGED <<went, lapsed, cancelled, price, need, sheet, attached, payments, refused, unkept, settler, cancelling, editing, wentWith>>
Refund(p) == "refund" \in Presses /\ ~cancelled /\ ticket[p].state = "paid" /\ ticket[p].pay \notin refunded
  /\ refunded' = refunded \cup {ticket[p].pay} /\ RefundSame /\ UNCHANGED ticket
WriteRefund(p) == ticket[p].state = "paid" /\ ticket[p].pay \in refunded
  /\ ticket' = [ticket EXCEPT ![p].state = "refunded"] /\ RefundSame /\ UNCHANGED refunded

Next ==
  \/ MarkLapsed
  \/ \E c \in Cards : StartSave(c) \/ SaveCard(c) \/ ForgetUnkept(c)
  \/ \E p \in Persons : Leave(p) \/ Refund(p) \/ WriteRefund(p)
  \/ \E s \in Settlers : ReadDue(s) \/ WriteAnswer(s) \/ ReadSpare(s) \/ ClearCard(s)
  \/ \E s \in Settlers, c \in Cards : Charge(s, c) \/ Forget(s, c)
  \/ \E cents \in Prices, n \in Needs : CheckEdit(cents, n)
  \/ WriteEdit \/ ReleaseOld \/ CheckCancel \/ WriteCancel

Spec == Init /\ [][Next]_vars

----------------------------------------------------------------------------
(* The promises. *)
Kept(c) == payments[c] - (IF c \in refunded THEN 1 ELSE 0)  \* payments made and not given back

(* Nobody is charged twice for one outing. *)
OncePerPerson == \A p \in Persons : Kept(<<p, 1>>) + (IF p \in TwoSheets THEN Kept(<<p, 2>>) ELSE 0) <= 1
(* Nobody is charged unless the outing reached its number, and never after its time was marked as passed. *)
OnlyIfItGoes == \A c \in Cards : payments[c] > 0 => went /\ ~lapsed
(* Nobody is left paying for an outing that was called off. *)
NobodyPaysForCalledOff == cancelled => \A c \in Cards : Kept(c) = 0
(* A card is charged the price its holder was shown, and only if as many were in as they were told. *)
(* A run only charges a ticket whose held price is the outing's, so the ticket's price is the one charged. *)
OnAgreedTerms == \A c \in Cards : payments[c] > 0 =>
  /\ wentWith >= sheet[c].told
  /\ ticket[c[1]].card = c => ticket[c[1]].cents = sheet[c].cents
=============================================================================
