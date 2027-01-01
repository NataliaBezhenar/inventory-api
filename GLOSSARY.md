# Inventory

Inventory management for a small shop's warehouse: products and their stock movements (receipts and write-offs), operated by warehouse staff.

## Language

### Access

**Employee**:
A member of the warehouse staff who is allowed to use the system. All Employees have equal rights.
_Avoid_: User, worker, account, operator

**Registration**:
The act of a person becoming an Employee by providing an email and a password. Open to anyone; it does not sign the Employee in.
_Avoid_: Sign-up, enrollment

**Login**:
An Employee proving their identity with email and password in order to start a Session.
_Avoid_: Sign-in, authentication (as a synonym for the act)

**Session**:
A period of up to 7 days during which an Employee is recognised without logging in again. It ends at a fixed time set at Login, or earlier on Logout. An Employee can have several Sessions at once.
_Avoid_: Token, cookie, connection

**Logout**:
An Employee ending their current Session before it expires. Other Sessions of the same Employee stay active.
_Avoid_: Sign-out
