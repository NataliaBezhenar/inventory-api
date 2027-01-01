# Inventory

Inventory management for a small shop's warehouse: products and their stock movements (receipts and write-offs), operated by warehouse staff.

## Language

### Stock

**Product**:
Something the shop keeps in its warehouse, with a name, a SKU and a Unit. The name can be changed; the SKU and Unit cannot. A Product is never deleted, so its Movements always remain.
_Avoid_: Item, good, article

**SKU**:
The unique code an Employee gives a Product when creating it. No two Products share a SKU, and it never changes.
_Avoid_: Article, code, part number

**Unit**:
The short label a Product is counted in, such as `pcs` or `kg`. It is only a label for people and never changes.
_Avoid_: Unit of measure (in code), measure

**Movement**:
A record that a quantity of a Product entered or left the warehouse. It is either a Receipt or a Write-off, has a whole positive quantity, an optional note, the Employee who recorded it and the time it was recorded. A Movement is never edited or deleted; a mistake is corrected by recording an opposite Movement.
_Avoid_: Transaction, operation, entry

**Receipt**:
A Movement that adds a quantity of a Product to the warehouse.
_Avoid_: Incoming, intake, arrival

**Write-off**:
A Movement that removes a quantity of a Product from the warehouse. It cannot remove more than the current Stock.
_Avoid_: Outgoing, issue, withdrawal

**Stock**:
The quantity of a Product currently in the warehouse: all its Receipts minus all its Write-offs. It is never negative, and a Product with no Movements has a Stock of 0.
_Avoid_: Balance, quantity on hand, inventory level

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
