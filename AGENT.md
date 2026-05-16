# Where to Sit
Description: Application that help events to manage seats in realtime.

Goal: Create an system that, on events, manage seats available and occupied realtime using cameras and AI, altogether with an app with top-down view of places to manage them.

Stack: Nodejs + NextJS

Features:
- AI Vision to generate a grid of seats after processing the seats on the place.
- Events when a place is occupied/available.
- Web Frontend with seats as grid with occupied + available seats following the real order of seats.


Considerations:
- Multiple cameras can be available on the space, since one camera is not enough to view the whole space. If one camera only is set, use only it. If there's multiple, be careful to scan the space correctly.
- The seats grid should be validated by the user.
