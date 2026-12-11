@domain
Feature: Event rules
  As the API
  I want the pure rules of the event in one place
  So that names, claims, login attempts and expiry behave the same everywhere

  @RF-1
  Scenario Outline: Names that differ only by accents or letter case are the same name
    Given the names "<names>"
    Then the names <result> unique

    Examples:
      | names                       | result  |
      | Ana, Luis, Marta            | are     |
      | Ana, Aná, Luis              | are not |
      | ana  lópez, Ana Lopez, Luis | are not |

  @RF-4 @RF-5 @RF-6
  Rule: A name is claimed by one device, and a device holds one name per event

    Scenario: Taking a free name
      Given a free name and a device without a name in the event
      When the device tries to take the name
      Then the device can take it

    Scenario: Taking my own name again is idempotent
      Given a name taken by the same device
      When the device tries to take the name
      Then the name is already the device's

    Scenario: A name taken by another device cannot be picked
      Given a name taken by another device
      When the device tries to take the name
      Then it fails with "name_taken"

    Scenario: A device can only have one name per event
      Given a free name and a device that already has another name in the event
      When the device tries to take the name
      Then it fails with "already_claimed"

  @RF-21
  Rule: Five wrong passwords in an hour block the login

    Scenario: Five failed attempts block the login
      Given an event without failed attempts
      When 5 failed attempts are recorded within 10 minutes
      Then trying again is not allowed
      But trying is allowed an hour after the first failure

    Scenario: Four failed attempts still allow trying
      Given an event without failed attempts
      When 4 failed attempts are recorded within 10 minutes
      Then trying is allowed

  @retention
  Rule: An event expires 90 days after it is created

    Scenario: The event is valid at 89 days and expires at 90
      Given an event created today
      Then it is still valid after 89 days
      And it expires after 90 days
