@api @RF-21
Feature: Recover the organizer access through the API
  As an organizer who lost the device or its data
  I want the browser fingerprint to only suggest my events and the password to grant access
  So that nobody gets in by looking like me, and guessing is limited

  Background:
    Given "Ana" has created the event "Navidad" from "Ana's iPhone" with the password "secreto123"

  Scenario: The fingerprint suggests the event but grants no access
    When "Ana on Safari" asks for recovery with the fingerprint of "Ana's iPhone"
    Then the event "Navidad" is suggested
    And "Ana on Safari" cannot open the panel of "Navidad"

  Scenario: A different fingerprint suggests nothing
    When "Stranger" asks for recovery with the fingerprint of "another phone"
    Then no event is suggested

  Scenario: With the right password the device becomes an administrator
    When "Ana on Safari" logs in to "Navidad" with the password "secreto123"
    Then the response is 200
    And "Ana" is an administrator of "Navidad"
    And "Ana on Safari" is an administrator of "Navidad"

  Scenario: A wrong password grants no access
    When "Stranger" logs in to "Navidad" with the password "guesswork"
    Then the response is 401 with the error "UNAUTHORIZED"

  Rule: Five wrong passwords in an hour block the login

    Scenario: After 5 failed attempts even the right password is blocked
      Given "Stranger" has failed the password of "Navidad" 5 times
      When "Ana on Safari" logs in to "Navidad" with the password "secreto123"
      Then the response is 429 with the error "TOO_MANY_ATTEMPTS"

    Scenario: The block is lifted an hour later
      Given "Stranger" has failed the password of "Navidad" 5 times
      And an hour has passed
      When "Ana on Safari" logs in to "Navidad" with the password "secreto123"
      Then the response is 200
