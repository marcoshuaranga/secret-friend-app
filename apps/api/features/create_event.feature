@api @RF-1 @RF-2 @RF-13 @RF-16
Feature: Create an event through the API
  As an organizer
  I want to create an event and become its administrator
  So that my group can draw their secret friends from a single unguessable link

  Scenario: The organizer creates an event and becomes its administrator
    When "Ana" creates the event "Navidad" with participants "Ana, Beto, Carla"
    Then the response is 201
    And the event link is long and unguessable
    And "Ana" is an administrator of "Navidad"

  Scenario: The largest allowed group of 50 participants is accepted
    When "Ana" creates an event with 50 participants
    Then the response is 201

  Scenario: An event with repeated names is rejected
    When "Ana" tries to create the event "Navidad" with participants "Ana, Beto, ana"
    Then the response is 400 with the error "INVALID_INPUT"

  Scenario: An event without an organizer password is rejected
    When "Ana" tries to create the event "Navidad" without a password
    Then the response is 400 with the error "INVALID_INPUT"

  @privacy
  Scenario: Public event data reveals no assignments
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla"
    When "Beto" opens the event "Navidad"
    Then the response is 200
    And the participants "Ana, Beto, Carla" are shown as available
    And the response contains no assignments

  @cost
  Scenario: API responses come from the Worker and are not cached
    When "Ana" requests the API status
    Then the response is 200
    And the response came from the Worker without cache
