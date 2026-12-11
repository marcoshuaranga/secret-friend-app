@api @RF-8 @RF-9 @RF-14 @privacy
Feature: See my secret friend through the API
  As a participant
  I want to get only my own assignment, once
  So that nobody else sees it and the roulette is spun only once

  Background:
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla, Dani"

  Scenario: Seeing my result for the first time
    Given "Beto" has picked the name "Beto" in "Navidad"
    When "Beto" requests the result in "Navidad"
    Then the response is 200
    And the secret friend is another participant, not "Beto"
    And the other participants do not include "Beto"
    And the result is new

  Scenario: The second time it says the result was already seen and it does not change
    Given "Beto" has picked the name "Beto" in "Navidad"
    And "Beto" has already seen the result in "Navidad"
    When "Beto" requests the result in "Navidad"
    Then the result had already been seen
    And the secret friend is the same as the first time
    And "Beto" is marked as having seen the result in "Navidad"

  Scenario: Without picking a name there is no result
    When "Intruder" requests the result in "Navidad"
    Then the response is 403 with the error "NOT_CLAIMED"

  @RF-11 @RF-12
  Scenario: Every participant sees only their own assignment and the draw is valid
    Given every participant has picked their name in "Navidad" from their own device
    When every participant requests their result in "Navidad"
    Then nobody drew themselves and everyone receives from exactly one person
