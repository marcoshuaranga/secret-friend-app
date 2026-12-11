@api @RF-4 @RF-5 @RF-6
Feature: Pick my own name through the API
  As a participant
  I want my device to claim my name
  So that only I can see my secret friend

  Background:
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla"

  Scenario: Picking a free name
    When "Beto" picks the name "Beto" in "Navidad"
    Then the response is 200
    And "Beto" is recognized as "Beto" in "Navidad"
    And the name "Beto" is shown as taken in "Navidad"

  Scenario: A taken name cannot be picked from another device
    Given "Beto" has picked the name "Beto" in "Navidad"
    When "Intruder" picks the name "Beto" in "Navidad"
    Then the response is 409 with the error "NAME_TAKEN"

  Scenario: Picking my own name again does not fail
    Given "Beto" has picked the name "Beto" in "Navidad"
    When "Beto" picks the name "Beto" in "Navidad"
    Then the response is 200

  Scenario: A device can only have one name per event
    Given "Beto" has picked the name "Beto" in "Navidad"
    When "Beto" picks the name "Carla" in "Navidad"
    Then the response is 409 with the error "ALREADY_CLAIMED"

  Scenario: A made-up link gives an error
    When "Beto" opens an event with a made-up link
    Then the response is 404 with the error "NOT_FOUND"
